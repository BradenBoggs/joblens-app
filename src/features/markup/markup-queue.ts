import { File } from 'expo-file-system';

import { collectionsKey } from '@/features/collections/collections';
import { projectMediaKey } from '@/features/media/use-project-media';
import { ownRowsSql, stillHasAccess } from '@/lib/access';
import { ApiError, apiRequest } from '@/lib/api';
import { getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';
import { normalizeHeaders } from '@/lib/storage-upload';

import type { AnnotationSet } from './annotations';
import {
  type MarkupSave,
  notifyMarkupSavesChanged,
  removeImage,
  savedAnnotations,
  savedMarkupQuery,
} from './markup-saves';

type DerivedUpload = {
  path: string;
  url: string;
  headers?: Record<string, string | string[]>;
  expires_at: string;
};

const MAX_BACKOFF_MS = 5 * 60 * 1000;

/**
 * Send markup saved on this phone, oldest first. Each one is three steps: ask where to
 * put the drawn picture, upload it straight to storage, then save the marks with it.
 * A photo that hasn't uploaded waits until JobLens has accepted it. The upload queue
 * runs this after photos, so it runs on the same triggers.
 */
export async function runMarkupQueue(): Promise<void> {
  const db = await getDatabase();
  await linkUploadedCaptures();

  // A send that was interrupted (app killed) starts again.
  await db.runAsync(
    `UPDATE markup_saves SET state = 'waiting' WHERE state = 'sending' AND updated_at < ?`,
    Date.now() - 2 * 60 * 1000,
  );

  const own = ownRowsSql();
  const ready = await db.getAllAsync<MarkupSave>(
    `SELECT * FROM markup_saves WHERE state = 'waiting' AND media_public_id IS NOT NULL
      AND next_attempt_at <= ? AND ${own.where} ORDER BY updated_at LIMIT 20`,
    Date.now(),
    ...own.params,
  );

  for (const save of ready) {
    if ((await sendMarkup(save)) === 'stop') return;
  }
}

/** Photos marked up before they uploaded get their JobLens id once it has accepted them. */
async function linkUploadedCaptures(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE markup_saves SET media_public_id = (
        SELECT captures.media_public_id FROM captures WHERE captures.id = markup_saves.capture_id
      )
      WHERE media_public_id IS NULL AND capture_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM captures WHERE captures.id = markup_saves.capture_id
          AND captures.state = 'done' AND captures.media_public_id IS NOT NULL
      )`,
  );
}

async function sendMarkup(save: MarkupSave): Promise<'sent' | 'stop'> {
  const db = await getDatabase();
  const mediaId = save.media_public_id as string;
  const base = `/projects/${encodeURIComponent(save.project_public_id)}/media/${encodeURIComponent(mediaId)}/annotations`;
  await db.runAsync(
    `UPDATE markup_saves SET state = 'sending', error = NULL WHERE id = ? AND state = 'waiting'`,
    save.id,
  );

  try {
    let renderedPath: string | null = null;

    if (save.image_uri) {
      const file = new File(save.image_uri);
      if (!file.exists) {
        // The picture is gone (storage cleared): nothing to send with these marks.
        await finish(save);

        return 'sent';
      }
      const upload = await apiRequest<DerivedUpload>(`${base}/upload-url`, {
        method: 'POST',
        body: { size: file.size },
      });
      const result = await file.upload(upload.url, {
        httpMethod: 'PUT',
        headers: normalizeHeaders(upload.headers ?? {}),
        sessionType: 'background',
      });
      if (result.status < 200 || result.status >= 300) {
        return retry(save, 'Upload interrupted. It will try again.');
      }
      renderedPath = upload.path;
    }

    const { annotation_set: saved } = await apiRequest<{ annotation_set: AnnotationSet | null }>(
      base,
      {
        method: 'POST',
        body: {
          base_version: save.base_version,
          annotation_data: savedAnnotations(save),
          rendered_path: renderedPath,
        },
      },
    );
    queryClient.setQueryData(savedMarkupQuery(save.project_public_id, mediaId).queryKey, (old) =>
      old ? { ...old, annotation_set: saved } : old,
    );
    // The grids show the marked-up photo once JobLens has made its preview.
    void queryClient.invalidateQueries({ queryKey: projectMediaKey(save.project_public_id) });
    void queryClient.invalidateQueries({ queryKey: collectionsKey(save.project_public_id) });
    await finish(save, saved?.version ?? save.base_version + 1);

    return 'sent';
  } catch (error) {
    return handleError(save, error);
  }
}

/**
 * The marks are on JobLens (or can't be sent). Remove the row, unless the user kept
 * editing while it was being sent: then the newer marks wait, drawn on the new version.
 */
async function finish(save: MarkupSave, version?: number): Promise<void> {
  const db = await getDatabase();
  const removed = await db.runAsync(
    'DELETE FROM markup_saves WHERE id = ? AND updated_at = ?',
    save.id,
    save.updated_at,
  );
  if (removed.changes === 0 && version !== undefined) {
    await db.runAsync('UPDATE markup_saves SET base_version = ? WHERE id = ?', version, save.id);
  }
  removeImage(save.image_uri);
  notifyMarkupSavesChanged();
}

async function handleError(save: MarkupSave, error: unknown): Promise<'sent' | 'stop'> {
  const db = await getDatabase();

  if (
    !(error instanceof ApiError) ||
    error.isOffline ||
    error.status === 429 ||
    error.status >= 500
  ) {
    return retry(save, 'Waiting for a connection.');
  }

  if (error.status === 401 || (error.status === 403 && !(await stillHasAccess()))) {
    // Signed out, or access ended: the markup waits on the phone like the photos do.
    await db.runAsync(
      `UPDATE markup_saves SET state = CASE WHEN state = 'sending' THEN 'waiting' ELSE state END
        WHERE id = ?`,
      save.id,
    );

    return 'stop';
  }

  if (error.status === 422 && error.errors.rendered_path) {
    // The picture didn't land in storage; send it again.
    return retry(save, error.firstError());
  }

  // Someone saved newer markup first (422 on base_version), or the photo is gone or can't
  // be marked up any more (404, 403): JobLens keeps what it has.
  await finish(save);

  return 'sent';
}

async function retry(save: MarkupSave, message: string): Promise<'sent'> {
  const db = await getDatabase();
  const attempts = save.attempts + 1;
  await db.runAsync(
    `UPDATE markup_saves SET state = CASE WHEN state = 'sending' THEN 'waiting' ELSE state END,
      attempts = ?, next_attempt_at = ?, error = ? WHERE id = ?`,
    attempts,
    Date.now() + Math.min(2 ** attempts * 1000, MAX_BACKOFF_MS),
    message,
    save.id,
  );
  notifyMarkupSavesChanged();

  return 'sent';
}
