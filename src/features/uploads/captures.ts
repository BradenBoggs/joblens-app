import { queryOptions } from '@tanstack/react-query';

import { currentAccount, ownRowsSql } from '@/lib/access';
import { getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';

export type CaptureState = 'waiting' | 'uploading' | 'checking' | 'done' | 'rejected';

export type Capture = {
  id: string;
  project_public_id: string;
  project_name: string;
  file_uri: string;
  filename: string;
  content_type: string;
  size: number;
  captured_at: string;
  latitude: number | null;
  longitude: number | null;
  location_accuracy: number | null;
  /** Taken with the JobLens camera or picked from the phone's library; null on photos saved before this was recorded. */
  capture_source: 'phone_camera' | 'phone_upload' | null;
  idempotency_key: string;
  session_key: string | null;
  media_public_id: string | null;
  state: CaptureState;
  attempts: number;
  next_attempt_at: number;
  error: string | null;
  /** The tags it gets when it uploads, as a JSON list of tag ids (phone ids for tags made here). */
  tag_ids?: string | null;
  /** Set when its tags changed after it started uploading: the tag ids it was sent with. */
  tags_sent?: string | null;
  /** Set when the photo was sent in a chat message: the message's `client_key` on this phone. */
  chat_client_key?: string | null;
  /** The chat message it uploads into, once JobLens has the message. */
  chat_message_id?: string | null;
  /** The `public_id` of the account that took it; only that account uploads it. Null on older rows. */
  account_id?: string | null;
  /** A video's still frame on this phone; cleared once JobLens has it. */
  poster_uri?: string | null;
  /** A video's length, when the phone knows it. */
  duration_ms?: number | null;
  /** The pieces of a large video already sent, as JSON `[{ part_number, etag }]`. */
  upload_parts?: string | null;
  /** How much of the file has been sent, for the progress bar. */
  bytes_sent?: number | null;
  updated_at: number;
};

/** Every write to the captures table calls this, so each capture query reads the table again. */
export function notifyCapturesChanged(): void {
  void queryClient.invalidateQueries({ queryKey: capturesQuery.queryKey });
}

/**
 * The photos on this phone, for data hooks. Read from the phone's own database, so
 * it works offline and is not saved a second time by the query persister.
 */
export const capturesQuery = queryOptions({
  queryKey: ['captures'] as const,
  queryFn: () => listCaptures(),
  networkMode: 'always',
  staleTime: Infinity,
  meta: { persist: false },
});

/** How many photos JobLens has not accepted yet, on the whole phone. */
export const pendingCountQuery = queryOptions({
  queryKey: [...capturesQuery.queryKey, 'pending-count'] as const,
  queryFn: () => pendingCount(),
  networkMode: 'always',
  staleTime: Infinity,
  meta: { persist: false },
});

/** The same count for each project. */
export const pendingCountsByProjectQuery = queryOptions({
  queryKey: [...capturesQuery.queryKey, 'pending-by-project'] as const,
  queryFn: () => pendingCountsByProject(),
  networkMode: 'always',
  staleTime: Infinity,
  meta: { persist: false },
});

/** Photos of one project that JobLens has not accepted yet. */
export function notUploaded(captures: Capture[] | undefined, projectId: string): Capture[] {
  return (captures ?? []).filter(
    (capture) => capture.project_public_id === projectId && capture.state !== 'done',
  );
}

export async function insertCapture(capture: Omit<Capture, 'updated_at'>): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO captures (id, project_public_id, project_name, file_uri, filename, content_type, size,
      captured_at, latitude, longitude, location_accuracy, capture_source, idempotency_key, session_key,
      media_public_id, state, attempts, next_attempt_at, error, tag_ids, chat_client_key, chat_message_id,
      account_id, poster_uri, duration_ms, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    capture.id,
    capture.project_public_id,
    capture.project_name,
    capture.file_uri,
    capture.filename,
    capture.content_type,
    capture.size,
    capture.captured_at,
    capture.latitude,
    capture.longitude,
    capture.location_accuracy,
    capture.capture_source,
    capture.idempotency_key,
    capture.session_key,
    capture.media_public_id,
    capture.state,
    capture.attempts,
    capture.next_attempt_at,
    capture.error,
    capture.tag_ids ?? null,
    capture.chat_client_key ?? null,
    capture.chat_message_id ?? null,
    capture.account_id ?? currentAccount(),
    capture.poster_uri ?? null,
    capture.duration_ms ?? null,
    Date.now(),
  );
  notifyCapturesChanged();
}

export async function updateCapture(
  id: string,
  changes: Partial<Omit<Capture, 'id' | 'updated_at'>>,
): Promise<void> {
  const entries = Object.entries(changes);

  if (entries.length === 0) {
    return;
  }

  const db = await getDatabase();
  await db.runAsync(
    `UPDATE captures SET ${entries.map(([column]) => `${column} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    ...entries.map(([, value]) => value as string | number | null),
    Date.now(),
    id,
  );
  notifyCapturesChanged();
}

export async function deleteCapture(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM captures WHERE id = ?', id);
  notifyCapturesChanged();
}

export async function listCaptures(): Promise<Capture[]> {
  const db = await getDatabase();

  return db.getAllAsync<Capture>(
    `SELECT * FROM captures
     WHERE state != 'done' OR updated_at > ?
     ORDER BY captured_at DESC LIMIT 500`,
    Date.now() - 24 * 60 * 60 * 1000,
  );
}

/** The signed-in account's photos not yet accepted by the server, per project. */
export async function pendingCountsByProject(): Promise<Record<string, number>> {
  const db = await getDatabase();
  const own = ownRowsSql();
  const rows = await db.getAllAsync<{ project_public_id: string; count: number }>(
    `SELECT project_public_id, COUNT(*) AS count FROM captures
     WHERE state IN ('waiting', 'uploading', 'checking', 'rejected') AND ${own.where}
     GROUP BY project_public_id`,
    ...own.params,
  );

  return Object.fromEntries(rows.map((row) => [row.project_public_id, row.count]));
}

/** How many of the signed-in account's photos JobLens has not accepted yet. */
export async function pendingCount(): Promise<number> {
  const db = await getDatabase();
  const own = ownRowsSql();
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM captures WHERE state IN ('waiting', 'uploading', 'checking', 'rejected') AND ${own.where}`,
    ...own.params,
  );

  return row?.count ?? 0;
}
