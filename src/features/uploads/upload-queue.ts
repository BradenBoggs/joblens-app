import * as Crypto from 'expo-crypto';
import { File, FileMode, Paths } from 'expo-file-system';
import * as Network from 'expo-network';

import { createdId, queueChange, runChanges } from '@/features/sync/changes';
import { ownRowsSql, stillHasAccess } from '@/lib/access';
import { ApiError, apiRequest } from '@/lib/api';
import { getDatabase } from '@/lib/database';

import { type Capture, updateCapture } from './captures';
import { uploadSource } from './upload-source';

type UploadAuthorization = {
  multipart: boolean;
  url?: string;
  headers?: Record<string, string | string[]>;
  /** Large videos go up in pieces of this size; the server signs each piece. */
  part_size?: number;
  part_count?: number;
  expires_at: string;
};

type SignedAddress = { url: string; headers: Record<string, string | string[]> };

type UploadedPart = { part_number: number; etag: string };

type ServerMedia = {
  public_id: string;
  upload_status: 'pending' | 'accepted' | 'failed';
  upload_failure_reason?: string | null;
};

/** Upload sessions group a run of photos; the server ends a session after 24 hours, so rotate well before. */
/** The reason shown for a photo that waits because access to the workspace ended. */
export const WAITING_FOR_ACCESS = 'Waiting for access to JobLens.';

/** The reason shown for a photo whose project was deleted; Photo uploads offers Move for it. */
export const PROJECT_DELETED = 'Its project was deleted on JobLens.';

/** A new upload starts with nothing sent. */
const FRESH_UPLOAD = { upload_parts: null, bytes_sent: null } as const;

const SESSION_LIFETIME_MS = 6 * 60 * 60 * 1000;
const MAX_BACKOFF_MS = 5 * 60 * 1000;

let running: Promise<void> | null = null;

/**
 * Send every photo that is waiting, then check the ones the server is processing.
 * Safe to call often (network change, app foreground, after capture, background task):
 * only one run happens at a time, and it does nothing without a connection.
 */
export function runUploadQueue(): Promise<void> {
  running ??= processQueue().finally(() => {
    running = null;
  });

  return running;
}

async function processQueue(): Promise<void> {
  const db = await getDatabase();

  // New projects and other changes go first, so photos of a project made offline have somewhere to go.
  await runChanges();

  // A run that was interrupted (app killed mid-transfer) starts those photos again.
  await db.runAsync(
    `UPDATE captures SET state = 'waiting' WHERE state = 'uploading' AND updated_at < ?`,
    Date.now() - 2 * 60 * 1000,
  );

  for (;;) {
    const network = await Network.getNetworkStateAsync();

    if (!network.isConnected || network.isInternetReachable === false) {
      return;
    }

    const concurrency = network.type === Network.NetworkStateType.WIFI ? 6 : 3;
    const own = ownRowsSql();
    const batch = await db.getAllAsync<Capture>(
      // Photos of a project still only on this phone wait until JobLens has created it.
      // Chat photos also wait until JobLens has their message. Another account's photos
      // wait until that account signs in. Photos go before videos, so a long video
      // doesn't hold back the photos taken around it.
      `SELECT * FROM captures WHERE state = 'waiting' AND next_attempt_at <= ? AND project_public_id NOT LIKE 'local-%'
        AND (chat_client_key IS NULL OR chat_message_id IS NOT NULL) AND ${own.where}
        ORDER BY content_type LIKE 'video/%', captured_at LIMIT ?`,
      Date.now(),
      ...own.params,
      concurrency,
    );

    if (batch.length === 0) {
      break;
    }

    const results = await Promise.all(batch.map(sendCapture));

    if (results.includes('stop')) {
      return;
    }
  }

  await checkProcessing();
}

type SendResult = 'sent' | 'retry' | 'stop';

async function sendCapture(capture: Capture): Promise<SendResult> {
  await updateCapture(capture.id, { state: 'uploading', error: null });

  try {
    const file = new File(capture.file_uri);

    if (!file.exists) {
      await updateCapture(capture.id, {
        state: 'rejected',
        error: `The ${isVideo(capture) ? 'video' : 'photo'} file is missing on this phone.`,
      });

      return 'sent';
    }

    const sessionKey = capture.session_key ?? (await currentSessionKey(capture.project_public_id));
    const started = await apiRequest<{ media: ServerMedia; upload: UploadAuthorization }>(
      `/projects/${capture.project_public_id}/media/uploads`,
      {
        method: 'POST',
        body: {
          idempotency_key: capture.idempotency_key,
          session_key: sessionKey,
          filename: capture.filename,
          content_type: capture.content_type,
          size: capture.size,
          ...uploadSource(capture),
          ...(await uploadTagIds(capture)),
          ...(capture.chat_message_id ? { chat_message_id: capture.chat_message_id } : {}),
        },
      },
    );
    await updateCapture(capture.id, {
      session_key: sessionKey,
      media_public_id: started.media.public_id,
    });

    if (started.media.upload_status !== 'pending') {
      return finishFromStatus(capture.id, started.media);
    }

    const mediaPath = `/projects/${capture.project_public_id}/media/${started.media.public_id}`;
    let parts: UploadedPart[] = [];
    let transfer: TransferResult;

    if (started.upload.multipart) {
      const sent = await transferParts(capture, file, mediaPath, started.upload);
      transfer = sent.result;
      parts = sent.parts;
    } else {
      transfer = await transferWhole(capture, file, started.upload as SignedAddress);

      // An address that expired while waiting gets refreshed once.
      if (transfer === 'expired') {
        const refreshed = await apiRequest<{ upload: SignedAddress }>(`${mediaPath}/upload-url`, {
          method: 'POST',
        });
        transfer = await transferWhole(capture, file, refreshed.upload);
      }
    }

    if (transfer !== 'ok') {
      return scheduleRetry(capture, 'Upload interrupted. It will try again.');
    }

    const completed = await apiRequest<{ media: ServerMedia }>(`${mediaPath}/complete`, {
      method: 'POST',
      headers: { 'X-Media-Upload-Async': '1' },
      ...(parts.length > 0 ? { body: { parts } } : {}),
    });
    await sendPoster(capture.id, mediaPath);

    return finishFromStatus(capture.id, completed.media);
  } catch (error) {
    return handleError(capture, error);
  }
}

type TransferResult = 'ok' | 'expired' | 'failed';

/** Send a file (or one piece of one) to a signed storage address. */
async function put(
  file: File,
  address: SignedAddress,
  onProgress?: (bytesSent: number) => void,
): Promise<{ result: TransferResult; etag: string | null }> {
  try {
    const response = await file.upload(address.url, {
      httpMethod: 'PUT',
      headers: normalizeHeaders(address.headers),
      sessionType: 'background',
      onProgress: onProgress ? ({ bytesSent }) => onProgress(bytesSent) : undefined,
    });

    if (response.status >= 200 && response.status < 300) {
      const etag = Object.entries(response.headers).find(
        ([name]) => name.toLowerCase() === 'etag',
      )?.[1];

      return { result: 'ok', etag: etag ?? null };
    }

    return { result: response.status === 403 ? 'expired' : 'failed', etag: null };
  } catch {
    return { result: 'failed', etag: null };
  }
}

/** A photo or small video goes up in one request. */
async function transferWhole(
  capture: Capture,
  file: File,
  address: SignedAddress,
): Promise<TransferResult> {
  const progress = isVideo(capture) ? progressWriter(capture.id, 0) : undefined;
  const { result } = await put(file, address, progress);

  return result;
}

/**
 * A large video goes up in the pieces the server chose (S3 multipart upload). Each
 * piece is copied to its own small file, sent, and remembered with its ETag, so after
 * lost signal or a closed app only the piece it was on is sent again.
 */
async function transferParts(
  capture: Capture,
  file: File,
  mediaPath: string,
  authorization: UploadAuthorization,
): Promise<{ result: TransferResult; parts: UploadedPart[] }> {
  const partSize = authorization.part_size ?? 0;
  const partCount = authorization.part_count ?? 0;
  const parts = JSON.parse(capture.upload_parts ?? '[]') as UploadedPart[];

  if (partSize <= 0 || partCount <= 0) {
    return { result: 'failed', parts };
  }

  const handle = file.open(FileMode.ReadOnly);
  const piece = new File(Paths.cache, `upload-part-${capture.id}`);

  try {
    for (let partNumber = 1; partNumber <= partCount; partNumber += 1) {
      if (parts.some((part) => part.part_number === partNumber)) continue;

      const offset = (partNumber - 1) * partSize;
      handle.offset = offset;
      const bytes = await handle.readBytes(partSize);
      if (piece.exists) piece.delete();
      piece.create();
      await piece.write(bytes);

      const address = await apiRequest<SignedAddress>(
        `${mediaPath}/parts/${partNumber}/upload-url`,
        {
          method: 'POST',
        },
      );
      const { result, etag } = await put(piece, address, progressWriter(capture.id, offset));

      if (result !== 'ok' || !etag) {
        return { result: result === 'ok' ? 'failed' : result, parts };
      }

      parts.push({ part_number: partNumber, etag });
      await updateCapture(capture.id, {
        upload_parts: JSON.stringify(parts),
        bytes_sent: Math.min(offset + bytes.length, capture.size),
      });
    }

    return { result: 'ok', parts: [...parts].sort((a, b) => a.part_number - b.part_number) };
  } finally {
    handle.close();
    if (piece.exists) piece.delete();
  }
}

/** Saves how much of a video has been sent, at most once a second, for the progress bar. */
function progressWriter(id: string, start: number): (bytesSent: number) => void {
  let last = 0;

  return (bytesSent) => {
    const now = Date.now();
    if (now - last < 1000) return;
    last = now;
    void updateCapture(id, { bytes_sent: start + bytesSent });
  };
}

/**
 * Send a video's still frame, made on the phone, so the image Worker can turn it into the
 * thumbnail; the server never opens the video. Without one the video keeps the play placeholder.
 */
async function sendPoster(id: string, mediaPath: string): Promise<void> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<Pick<Capture, 'poster_uri'>>(
    'SELECT poster_uri FROM captures WHERE id = ?',
    id,
  );
  if (!row?.poster_uri) return;

  const poster = new File(row.poster_uri);

  try {
    if (poster.exists) {
      const address = await apiRequest<SignedAddress>(`${mediaPath}/poster/upload-url`, {
        method: 'POST',
        body: { size: poster.size },
      });
      const { result } = await put(poster, address);
      if (result !== 'ok') return;
      await apiRequest(`${mediaPath}/poster`, { method: 'POST' });
    }
  } catch (error) {
    // 409: JobLens already has a still frame for it. Anything else tries again on the next run.
    if (!(error instanceof ApiError) || error.status !== 409) return;
  }

  if (poster.exists) poster.delete();
  await updateCapture(id, { poster_uri: null });
}

export function isVideo(capture: Pick<Capture, 'content_type'>): boolean {
  return capture.content_type.startsWith('video/');
}

function normalizeHeaders(headers: Record<string, string | string[]>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(headers)
      .filter(([name]) => !['host', 'content-length'].includes(name.toLowerCase()))
      .map(([name, value]) => [name, Array.isArray(value) ? value.join(', ') : value]),
  );
}

async function finishFromStatus(id: string, media: ServerMedia): Promise<SendResult> {
  if (media.upload_status === 'accepted') {
    await markAccepted(id);
  } else if (media.upload_status === 'failed') {
    await updateCapture(id, {
      state: 'rejected',
      error: media.upload_failure_reason ?? 'JobLens could not accept this file.',
    });
  } else {
    await updateCapture(id, { state: 'checking' });
  }

  return 'sent';
}

async function handleError(capture: Capture, error: unknown): Promise<SendResult> {
  if (
    !(error instanceof ApiError) ||
    error.isOffline ||
    error.status === 429 ||
    error.status >= 500
  ) {
    return scheduleRetry(capture, 'Waiting for a connection.');
  }

  if (error.status === 401) {
    // Signed out on the server: keep the photo and wait for sign-in.
    await updateCapture(capture.id, { state: 'waiting', error: 'Sign in again to upload.' });

    return 'stop';
  }

  if (error.status === 403 && !(await stillHasAccess())) {
    // Access ended (removed, or the workspace paused team access): the photo waits on the phone.
    await updateCapture(capture.id, { state: 'waiting', error: WAITING_FOR_ACCESS });

    return 'stop';
  }

  if (error.status === 404) {
    // The project was deleted (or its upload is gone): the member can move the photo or discard it.
    await updateCapture(capture.id, { state: 'rejected', error: PROJECT_DELETED });

    return 'sent';
  }

  if (error.status === 422 && error.errors.session_key) {
    // The upload session ended; start this photo in a fresh one.
    await rotateSessionKey(capture.project_public_id);
    await updateCapture(capture.id, {
      state: 'waiting',
      session_key: null,
      media_public_id: null,
      ...FRESH_UPLOAD,
      attempts: capture.attempts + 1,
      next_attempt_at: Date.now() + 2000,
    });

    return 'retry';
  }

  await updateCapture(capture.id, { state: 'rejected', error: error.firstError() });

  return 'sent';
}

async function scheduleRetry(capture: Capture, message: string): Promise<SendResult> {
  const attempts = capture.attempts + 1;
  const delay = Math.min(2 ** attempts * 1000, MAX_BACKOFF_MS);
  await updateCapture(capture.id, {
    state: 'waiting',
    attempts,
    next_attempt_at: Date.now() + delay,
    error: message,
  });

  return 'retry';
}

/** Ask the server about photos it is still checking, a project at a time. */
async function checkProcessing(): Promise<void> {
  const db = await getDatabase();
  const own = ownRowsSql();
  const checking = await db.getAllAsync<Capture>(
    `SELECT * FROM captures WHERE state = 'checking' AND media_public_id IS NOT NULL AND ${own.where} LIMIT 300`,
    ...own.params,
  );
  const byProject = new Map<string, Capture[]>();
  checking.forEach((capture) => {
    byProject.set(capture.project_public_id, [
      ...(byProject.get(capture.project_public_id) ?? []),
      capture,
    ]);
  });

  for (const [projectId, captures] of byProject) {
    for (let index = 0; index < captures.length; index += 100) {
      const chunk = captures.slice(index, index + 100);
      const query = chunk
        .map((capture) => `ids[]=${encodeURIComponent(capture.media_public_id ?? '')}`)
        .join('&');

      try {
        const { media } = await apiRequest<{ media: ServerMedia[] }>(
          `/projects/${projectId}/media/uploads/status?${query}`,
        );
        for (const item of media) {
          const capture = chunk.find((candidate) => candidate.media_public_id === item.public_id);
          if (capture) {
            await finishFromStatus(capture.id, item);
          }
        }
      } catch {
        // Try again on the next run.
      }
    }
  }
}

/** The local copy is only deleted after the server accepted the photo. */
async function markAccepted(id: string): Promise<void> {
  const db = await getDatabase();
  const capture = await db.getFirstAsync<Capture>('SELECT * FROM captures WHERE id = ?', id);

  if (capture) {
    if (capture.poster_uri && capture.media_public_id) {
      await sendPoster(
        id,
        `/projects/${capture.project_public_id}/media/${capture.media_public_id}`,
      );
    }
    for (const uri of [capture.file_uri, capture.poster_uri]) {
      const file = uri ? new File(uri) : null;
      if (file?.exists) {
        file.delete();
      }
    }
  }

  await updateCapture(id, { state: 'done', error: null, tags_sent: null, poster_uri: null });
  if (capture?.tags_sent && capture.media_public_id) {
    await queueRetag(capture, capture.media_public_id);
  }
}

/**
 * Its tags were changed while it was uploading, after it was sent with others:
 * now that JobLens has the photo, send the difference like any other tag change.
 */
async function queueRetag(capture: Capture, mediaId: string): Promise<void> {
  const sent = JSON.parse(capture.tags_sent ?? '[]') as string[];
  const wanted = JSON.parse(capture.tag_ids ?? '[]') as string[];
  const tagsAdd = wanted.filter((id) => !sent.includes(id));
  const tagsRemove = sent.filter((id) => !wanted.includes(id));
  if (tagsAdd.length === 0 && tagsRemove.length === 0) return;

  await queueChange('tag_media', capture.project_public_id, {
    media: [mediaId],
    tags_add: tagsAdd,
    tags_remove: tagsRemove,
    tag_names: [],
  });
}

async function currentSessionKey(projectId: string): Promise<string> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM meta WHERE key = ?',
    `session:${projectId}`,
  );

  if (row) {
    const { key, startedAt } = JSON.parse(row.value) as { key: string; startedAt: number };
    if (Date.now() - startedAt < SESSION_LIFETIME_MS) {
      return key;
    }
  }

  return rotateSessionKey(projectId);
}

async function rotateSessionKey(projectId: string): Promise<string> {
  const db = await getDatabase();
  const key = Crypto.randomUUID();
  await db.runAsync(
    'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
    `session:${projectId}`,
    JSON.stringify({ key, startedAt: Date.now() }),
  );

  return key;
}

/** Put a photo whose project was deleted into another project, and send it again. */
export async function moveCapture(
  id: string,
  project: { public_id: string; name: string },
): Promise<void> {
  await updateCapture(id, {
    project_public_id: project.public_id,
    project_name: project.name,
    // Tags belong to the old project.
    tag_ids: null,
    state: 'waiting',
    attempts: 0,
    next_attempt_at: 0,
    error: null,
    session_key: null,
    media_public_id: null,
    ...FRESH_UPLOAD,
    idempotency_key: Crypto.randomUUID(),
  });
  void runUploadQueue();
}

/** Put a rejected photo back in the queue when the user taps Retry. */
export async function retryCapture(id: string): Promise<void> {
  await updateCapture(id, {
    state: 'waiting',
    attempts: 0,
    next_attempt_at: 0,
    error: null,
    session_key: null,
    media_public_id: null,
    ...FRESH_UPLOAD,
    idempotency_key: Crypto.randomUUID(),
  });
  void runUploadQueue();
}

/**
 * The capture's tags as the server's ids. Tags made on this phone are created first
 * (changes run before uploads); one JobLens refused is left off rather than holding the photo back.
 */
async function uploadTagIds(capture: Capture): Promise<{ tag_ids?: string[] }> {
  if (!capture.tag_ids) return {};

  const ids = await Promise.all((JSON.parse(capture.tag_ids) as string[]).map(createdId));
  const tagIds = ids.filter((id): id is string => id !== null);

  return tagIds.length > 0 ? { tag_ids: tagIds } : {};
}
