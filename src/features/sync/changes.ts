import * as Crypto from 'expo-crypto';
import * as Network from 'expo-network';

import { notifyCapturesChanged } from '@/features/uploads/captures';
import { replaceLocalCollection } from '@/features/collections/collection-cache';
import type { MediaCollection } from '@/features/collections/collections';
import {
  type ProjectDetailsResponse,
  replaceLocalProject,
  saveProjectDetails,
} from '@/features/projects/project-cache';
import { ApiError, apiRequest } from '@/lib/api';
import { getDatabase } from '@/lib/database';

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
type Listener = () => void;

const listeners = new Set<Listener>();
let running: Promise<void> | null = null;

export function subscribeToChanges(listener: Listener): () => void {
  listeners.add(listener);

  return () => listeners.delete(listener);
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

/** Queue a change, then try to send it at once. It waits on the phone while there is no signal. */
export async function queueChange<K extends ChangeKind>(
  kind: K,
  projectId: string,
  payload: ChangePayloads[K],
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO pending_changes (id, kind, project_id, payload, state, created_at) VALUES (?, ?, ?, ?, 'waiting', ?)`,
    Crypto.randomUUID(),
    kind,
    projectId,
    JSON.stringify(payload),
    Date.now(),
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

/** Changes not yet on JobLens: waiting, and failed (shown on the Photo uploads page). */
export async function changeCounts(): Promise<{ waiting: number; failed: number }> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ waiting: number; failed: number }>(
    `SELECT COALESCE(SUM(state != 'failed'), 0) AS waiting, COALESCE(SUM(state = 'failed'), 0) AS failed FROM pending_changes`,
  );

  return { waiting: row?.waiting ?? 0, failed: row?.failed ?? 0 };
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

  for (const change of await listChanges()) {
    if (change.state === 'failed') continue;
    if (change.next_attempt_at > Date.now()) return;

    const request = requestFor(change, (id) => idMap.get(id) ?? null);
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
      const outcome = outcomeFor(error);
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
        outcome === 'stop' ? 'Sign in again to send this change.' : 'Waiting for a connection.',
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
  const db = await getDatabase();

  if (change.kind === 'create_project') {
    const created = response as ProjectDetailsResponse;
    idMap.set(change.project_id, created.data.public_id);
    await replaceLocalProject(change.project_id, created);
    await db.runAsync(
      'UPDATE pending_changes SET project_id = ? WHERE project_id = ?',
      created.data.public_id,
      change.project_id,
    );
    await rememberId(change.project_id, created.data.public_id);
    // Its photos can upload now.
    notifyCapturesChanged();
  } else if (change.kind === 'update_project' || change.kind === 'update_status') {
    await saveProjectDetails(response as ProjectDetailsResponse);
  } else if (change.kind === 'create_collection') {
    const { data } = response as { data: MediaCollection };
    const payload = change.payload as ChangePayloads['create_collection'];
    idMap.set(payload.local_id, data.public_id);
    await replaceLocalCollection(change.project_id, payload.local_id, data);
    await rememberId(payload.local_id, data.public_id);
  }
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
 * Forget a change that JobLens refused. Discarding a new project also removes it
 * from this phone with everything queued for it; its photos stay on the Photo
 * uploads page, marked as not uploaded, so none is lost without the member seeing it.
 */
export async function discardChange(id: string): Promise<void> {
  const db = await getDatabase();
  const change = (await listChanges()).find((candidate) => candidate.id === id);
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM pending_changes WHERE id = ?', id);
    if (change?.kind === 'create_project') {
      await db.runAsync('DELETE FROM pending_changes WHERE project_id = ?', change.project_id);
      await db.runAsync('DELETE FROM projects WHERE public_id = ?', change.project_id);
      await db.runAsync('DELETE FROM project_details WHERE public_id = ?', change.project_id);
      await db.runAsync('DELETE FROM project_sections WHERE public_id = ?', change.project_id);
      await db.runAsync(
        `UPDATE captures SET state = 'rejected', error = 'Its project was not created on JobLens.' WHERE project_public_id = ? AND state != 'done'`,
        change.project_id,
      );
    }
  });
  notify();
  notifyCapturesChanged();
}
