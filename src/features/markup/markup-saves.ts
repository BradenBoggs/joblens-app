import { queryOptions } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';

import { projectKey } from '@/features/sync/use-project-query';
import { currentAccount, ownRowsSql } from '@/lib/access';
import { apiRequest } from '@/lib/api';
import { getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';

import { type Annotation, type AnnotationSet, isUsable } from './annotations';

/**
 * `editing`: open in the editor, not drawn into a picture yet. `waiting`: drawn and
 * ready to send. `sending`: on its way to JobLens.
 */
export type MarkupSaveState = 'editing' | 'waiting' | 'sending';

/** Markup saved on this phone and not on JobLens yet. One row a photo. */
export type MarkupSave = {
  /** The photo's `public_id` on JobLens, or its capture id while it hasn't uploaded. */
  id: string;
  project_public_id: string;
  capture_id: string | null;
  media_public_id: string | null;
  /** JSON list of marks. */
  annotation_data: string;
  /** The markup version it was drawn on; 0 for a photo with none. */
  base_version: number;
  /** The photo with the marks drawn in, a PNG on this phone. Null when the marks were all removed. */
  image_uri: string | null;
  state: MarkupSaveState;
  attempts: number;
  next_attempt_at: number;
  error: string | null;
  account_id: string | null;
  updated_at: number;
};

/** The photo the editor is on: uploaded (`media`) or still on this phone (`capture`). */
export type MarkupTarget =
  | { kind: 'media'; projectId: string; mediaId: string }
  | { kind: 'capture'; projectId: string; captureId: string; mediaId: string | null };

export function targetKey(target: MarkupTarget): string {
  return target.kind === 'media' ? target.mediaId : target.captureId;
}

/** What JobLens has for an uploaded photo: its markup, and the clean photo to draw on. */
export type SavedMarkup = {
  annotation_set: AnnotationSet | null;
  /** A short-lived private address, so it is asked for again each time the editor opens. */
  original_preview_url: string | null;
};

/** Markup JobLens has for an uploaded photo. Saved by the query persister, so the marks open offline too. */
export function savedMarkupQuery(projectId: string, mediaId: string) {
  return queryOptions({
    queryKey: projectKey(projectId, 'media', mediaId, 'markup'),
    queryFn: () =>
      apiRequest<SavedMarkup>(
        `/projects/${encodeURIComponent(projectId)}/media/${encodeURIComponent(mediaId)}/annotations`,
      ),
    staleTime: 0,
  });
}

/** Every markup save on this phone, for the strip's dots and the Uploads count. */
export const markupSavesQuery = queryOptions({
  queryKey: ['markup-saves'] as const,
  queryFn: async () => {
    const db = await getDatabase();
    const own = ownRowsSql();

    return db.getAllAsync<MarkupSave>(
      `SELECT * FROM markup_saves WHERE ${own.where} ORDER BY updated_at`,
      ...own.params,
    );
  },
  networkMode: 'always',
  staleTime: Infinity,
  meta: { persist: false },
});

export function notifyMarkupSavesChanged(): void {
  void queryClient.invalidateQueries({ queryKey: markupSavesQuery.queryKey });
}

/** The save for a photo, whichever id it was saved under. */
export async function findMarkupSave(target: MarkupTarget): Promise<MarkupSave | null> {
  const db = await getDatabase();
  const ids = [targetKey(target), target.mediaId].filter((id): id is string => !!id);

  return db.getFirstAsync<MarkupSave>(
    `SELECT * FROM markup_saves WHERE id IN (${ids.map(() => '?').join(', ')})
      OR media_public_id IN (${ids.map(() => '?').join(', ')}) LIMIT 1`,
    ...ids,
    ...ids,
  );
}

/**
 * Keep the marks while the editor is open, so nothing is lost if the app closes.
 * They are drawn into a picture and sent once the user leaves the photo.
 */
export async function keepEditing(
  target: MarkupTarget,
  annotations: Annotation[],
  baseVersion: number,
): Promise<void> {
  const db = await getDatabase();
  const existing = await findMarkupSave(target);
  // A drawn picture not sent yet is out of date now. One being sent is the queue's to remove.
  if (existing?.state === 'waiting') removeImage(existing.image_uri);
  await db.runAsync(
    `INSERT OR REPLACE INTO markup_saves
      (id, project_public_id, capture_id, media_public_id, annotation_data, base_version, image_uri,
       state, attempts, next_attempt_at, error, account_id, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, 'editing', 0, 0, NULL, ?, ?)`,
    existing?.id ?? targetKey(target),
    target.projectId,
    target.kind === 'capture' ? target.captureId : (existing?.capture_id ?? null),
    target.mediaId ?? existing?.media_public_id ?? null,
    JSON.stringify(annotations),
    existing?.base_version ?? baseVersion,
    currentAccount(),
    Date.now(),
  );
  notifyMarkupSavesChanged();
}

function markupDirectory(): Directory {
  const directory = new Directory(Paths.document, 'markup');
  if (!directory.exists) directory.create({ intermediates: true });

  return directory;
}

/**
 * The user left the photo: keep the drawn picture with the marks and queue them.
 * `png` is null when every mark was removed, which clears the photo's markup.
 */
async function finishEditing(
  target: MarkupTarget,
  marks: Annotation[],
  png: Uint8Array | null,
): Promise<void> {
  const db = await getDatabase();
  const save = await findMarkupSave(target);
  if (!save || save.state !== 'editing') return;

  let imageUri: string | null = null;
  if (png) {
    const file = new File(markupDirectory(), `${save.id}-${Date.now()}.png`);
    file.create();
    file.write(png);
    imageUri = file.uri;
  }
  removeImage(save.image_uri);
  await db.runAsync(
    `UPDATE markup_saves SET annotation_data = ?, image_uri = ?, state = 'waiting', updated_at = ?
      WHERE id = ?`,
    JSON.stringify(marks),
    imageUri,
    Date.now(),
    save.id,
  );
  notifyMarkupSavesChanged();
}

/** Forget a save without sending it: its marks match what JobLens already has. */
export async function dropMarkupSave(save: MarkupSave): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM markup_saves WHERE id = ?', save.id);
  removeImage(save.image_uri);
  notifyMarkupSavesChanged();
}

export function removeImage(uri: string | null): void {
  if (!uri) return;
  const file = new File(uri);
  if (file.exists) file.delete();
}

/** The marks a save holds. */
export function savedAnnotations(save: MarkupSave): Annotation[] {
  return JSON.parse(save.annotation_data) as Annotation[];
}

/** The ink last used, so markup opens with it. */
export async function lastMarkupColor(): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM meta WHERE key = ?',
    'markup:color',
  );

  return row?.value ?? null;
}

export async function rememberMarkupColor(color: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
    'markup:color',
    color,
  );
}

/**
 * The user left the photo: draw the marks into it and queue them, or forget them when
 * they are what JobLens already has. A photo that couldn't be shown stays open for
 * editing and is drawn the next time it opens.
 */
export async function commitMarkup(
  target: MarkupTarget,
  draw: ((marks: Annotation[]) => Promise<Uint8Array>) | null,
  server: { marks: Annotation[]; version: number },
): Promise<boolean> {
  const save = await findMarkupSave(target);
  if (!save || save.state !== 'editing') return false;
  // An empty label left behind by closing mid-typing is not a mark.
  const marks = savedAnnotations(save).filter(isUsable);
  if (
    save.base_version === server.version &&
    JSON.stringify(marks) === JSON.stringify(server.marks)
  ) {
    await dropMarkupSave(save);

    return false;
  }
  if (marks.length === 0) {
    await finishEditing(target, marks, null);

    return true;
  }
  if (!draw) return false;
  await finishEditing(target, marks, await draw(marks));

  return true;
}
