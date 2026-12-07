import { queryOptions, useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';

import { currentAccount, ownRowsSql, stillHasAccess } from '@/lib/access';
import { ApiError, apiRequest } from '@/lib/api';
import { getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';

import {
  type ChangeKind,
  type ChangePayloads,
  failureMessage,
  isLocalId,
  outcomeFor,
  type PendingChange,
  requestFor,
  retryDelay,
} from './change-plan';

type Row = Omit<PendingChange, 'payload'> & { payload: string };

/** Something made on this phone that JobLens has now created, with its real id. */
export type CreatedRecord = { phoneId: string; publicId: string };

/**
 * What a feature does with its own kind of change. The queue only sends changes in
 * order; each feature updates what the phone shows once JobLens answers.
 */
export type ChangeHandler<K extends ChangeKind> = {
  /** JobLens accepted the change. Return the record it created from a phone id, if any. */
  sent?: (change: PendingChange<K>, response: unknown) => Promise<CreatedRecord | void>;
  /** The member discarded a change JobLens refused. */
  discarded?: (change: PendingChange<K>) => Promise<void>;
  /**
   * Called just before sending. Return the change to send (its payload may be brought up to
   * date), or null to hold it and everything queued after it until the next run.
   */
  prepare?: (change: PendingChange<K>) => Promise<PendingChange<K> | null>;
};

const handlers: { [K in ChangeKind]?: ChangeHandler<K> } = {};

/** Called once at startup by each feature for the change kinds it owns. */
export function registerChangeHandler<K extends ChangeKind>(
  kind: K,
  handler: ChangeHandler<K>,
): void {
  (handlers as Record<K, ChangeHandler<K>>)[kind] = handler;
}

function handlerFor<K extends ChangeKind>(change: PendingChange<K>): ChangeHandler<K> | undefined {
  return (handlers as Record<K, ChangeHandler<K> | undefined>)[change.kind];
}

let running: Promise<void> | null = null;

const pendingChangesKey = ['pending-changes'] as const;

/** The changes waiting on this phone, read from its database (not saved again by the persister). */
export const pendingChangesQuery = queryOptions({
  queryKey: pendingChangesKey,
  queryFn: () => listChanges(),
  networkMode: 'always',
  staleTime: Infinity,
  meta: { persist: false },
});

/** The waiting and failed changes. Updates whenever the queue changes. */
export function usePendingChanges(): PendingChange[] | undefined {
  return useQuery(pendingChangesQuery).data;
}

/**
 * The server's id for something made on this phone, once JobLens has created it.
 * Null while it is still waiting. An open page uses it to move to the real address.
 */
export function useCreatedId(phoneId: string): string | null {
  const { data } = useQuery({
    queryKey: [...pendingChangesKey, 'created', phoneId],
    queryFn: () => createdId(phoneId),
    networkMode: 'always',
    staleTime: Infinity,
    enabled: isLocalId(phoneId),
    meta: { persist: false },
  });

  return isLocalId(phoneId) ? (data ?? null) : phoneId;
}

/** Everything that reads the queue reads it again. */
function notify(): void {
  void queryClient.invalidateQueries({ queryKey: pendingChangesKey });
}

/** Queue a change, then try to send it at once. It waits on the phone while there is no signal. */
export async function queueChange<K extends ChangeKind>(
  kind: K,
  projectId: string,
  payload: ChangePayloads[K],
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO pending_changes (id, kind, project_id, payload, state, created_at, account_id) VALUES (?, ?, ?, ?, 'waiting', ?, ?)`,
    Crypto.randomUUID(),
    kind,
    projectId,
    JSON.stringify(payload),
    Date.now(),
    currentAccount(),
  );
  notify();
  void runChanges();
}

export async function listChanges(): Promise<PendingChange[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<Row>(
    'SELECT * FROM pending_changes ORDER BY created_at, rowid',
  );

  return rows.map((row) => ({ ...row, payload: JSON.parse(row.payload) }) as PendingChange);
}

/**
 * Send waiting changes in the order they were made, so a project is created
 * before its edits, and a collection before photos are added to it. One that
 * can't be sent yet holds back the rest until the next run.
 */
export function runChanges(): Promise<void> {
  running ??= processChanges().finally(() => {
    running = null;
  });

  return running;
}

async function processChanges(): Promise<void> {
  const network = await Network.getNetworkStateAsync();
  if (!network.isConnected || network.isInternetReachable === false) return;

  const db = await getDatabase();
  await db.runAsync(`UPDATE pending_changes SET state = 'waiting' WHERE state = 'sending'`);
  const created = await db.getAllAsync<{ key: string; value: string }>(
    `SELECT key, value FROM meta WHERE key LIKE 'created:%'`,
  );
  created.forEach((row) => idMap.set(row.key.slice('created:'.length), row.value));

  const own = ownRowsSql();
  const ownIds = new Set(
    (
      await db.getAllAsync<{ id: string }>(
        `SELECT id FROM pending_changes WHERE ${own.where}`,
        ...own.params,
      )
    ).map((row) => row.id),
  );

  for (const change of await listChanges()) {
    if (change.state === 'failed') continue;
    // Another account's changes wait until that account signs in on this phone.
    if (!ownIds.has(change.id)) continue;
    if (change.next_attempt_at > Date.now()) return;

    const handler = handlerFor(change);
    const prepared = handler?.prepare ? await handler.prepare(change) : change;
    // Something it needs first, such as a photo, is still on its way.
    if (!prepared) return;

    const request = requestFor(prepared, (id) => idMap.get(id) ?? null);
    if (!request) {
      // What it belongs to was never created on JobLens, so it can't be sent.
      await markFailed(change, 'What this change belongs to could not be created on JobLens.');
      continue;
    }

    await db.runAsync(`UPDATE pending_changes SET state = 'sending' WHERE id = ?`, change.id);
    try {
      const response = await apiRequest<unknown>(request.path, {
        method: request.method,
        body: request.body,
      });
      await applyResult(change, response);
      await db.runAsync('DELETE FROM pending_changes WHERE id = ?', change.id);
      notify();
    } catch (error) {
      // A 403 because access ended (not because of this change) keeps it waiting.
      const accessEnded =
        error instanceof ApiError && error.status === 403 && !(await stillHasAccess());
      const outcome = accessEnded ? 'stop' : outcomeFor(error);
      if (outcome === 'failed') {
        await markFailed(change, failureMessage(error));
        continue;
      }
      // No signal is not the change's fault: try again as soon as the next run, without backing off.
      const attempts =
        error instanceof ApiError && error.isOffline ? change.attempts : change.attempts + 1;
      await db.runAsync(
        `UPDATE pending_changes SET state = 'waiting', attempts = ?, next_attempt_at = ?, error = ? WHERE id = ?`,
        attempts,
        outcome === 'stop' || attempts === change.attempts ? 0 : Date.now() + retryDelay(attempts),
        accessEnded
          ? 'Waiting for access to JobLens.'
          : outcome === 'stop'
            ? 'Sign in again to send this change.'
            : 'Waiting for a connection.',
        change.id,
      );
      notify();

      return;
    }
  }
}

/** Phone ids JobLens has answered, so changes queued behind a create find the real id. */
const idMap = new Map<string, string>();

async function applyResult(change: PendingChange, response: unknown): Promise<void> {
  const created = await handlerFor(change)?.sent?.(change, response);
  if (!created) return;

  const db = await getDatabase();
  idMap.set(created.phoneId, created.publicId);
  // Changes queued for a project made on this phone now belong to its real id.
  await db.runAsync(
    'UPDATE pending_changes SET project_id = ? WHERE project_id = ?',
    created.publicId,
    created.phoneId,
  );
  await rememberId(created.phoneId, created.publicId);
}

async function rememberId(phoneId: string, publicId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
    `created:${phoneId}`,
    publicId,
  );
}

/**
 * The server's id for something made on this phone, once JobLens has created it.
 * An open page uses it to move to the real project or collection.
 */
export async function createdId(phoneId: string): Promise<string | null> {
  if (!isLocalId(phoneId)) return phoneId;
  if (idMap.has(phoneId)) return idMap.get(phoneId) ?? null;

  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM meta WHERE key = ?',
    `created:${phoneId}`,
  );
  if (row) idMap.set(phoneId, row.value);

  return row?.value ?? null;
}

async function markFailed(change: PendingChange, message: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE pending_changes SET state = 'failed', error = ? WHERE id = ?`,
    message,
    change.id,
  );
  notify();
}

/** Try a failed change again (the member tapped Retry). */
export async function retryChange(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE pending_changes SET state = 'waiting', attempts = 0, next_attempt_at = 0, error = NULL WHERE id = ?`,
    id,
  );
  notify();
  void runChanges();
}

/**
 * Forget a change that JobLens refused. The feature that owns it cleans up what
 * the phone showed for it (a discarded new project leaves with everything queued for it).
 */
export async function discardChange(id: string): Promise<void> {
  const db = await getDatabase();
  const change = (await listChanges()).find((candidate) => candidate.id === id);
  await db.runAsync('DELETE FROM pending_changes WHERE id = ?', id);
  if (change) await handlerFor(change)?.discarded?.(change);
  notify();
}

/** Remove every change queued for a project, when the project itself is discarded. */
export async function discardChangesFor(projectId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM pending_changes WHERE project_id = ?', projectId);
  notify();
}
