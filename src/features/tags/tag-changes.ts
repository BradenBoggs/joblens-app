import type { InfiniteData } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';

import type { MediaItem, MediaPage } from '@/features/media/project-media';
import { projectMediaKey } from '@/features/media/use-project-media';
import { localId } from '@/features/sync/change-plan';
import { queueChange, registerChangeHandler } from '@/features/sync/changes';
import { projectKey } from '@/features/sync/use-project-query';
import { queryClient } from '@/lib/query-client';

import { type MediaTag, sameTagName, type Tag, tagsKey } from './tags';

/**
 * The tag with this name, or a new one made on this phone that is created on
 * JobLens when there is signal. Returns its id (a phone id for a new tag).
 */
export async function findOrCreateTag(projectId: string, name: string, tags: Tag[]): Promise<Tag> {
  const existing = tags.find((tag) => sameTagName(tag.name, name));
  if (existing) return existing;

  const phoneId = localId(Crypto.randomUUID());
  const trimmed = name.trim();
  await queueChange('create_tag', projectId, { local_id: phoneId, name: trimmed });

  return { public_id: phoneId, name: trimmed, media_count: 0, waiting: true };
}

/** The server takes up to 100 photos per request. */
const BATCH = 100;

type Listener = () => void;
const tagListeners = new Set<Listener>();

/** Called after photos are tagged, so Media can leave select mode. */
export function subscribeToTagging(listener: Listener): () => void {
  tagListeners.add(listener);

  return () => {
    tagListeners.delete(listener);
  };
}

function isMediaPages(data: unknown): data is InfiniteData<MediaPage> {
  return (
    typeof data === 'object' &&
    data !== null &&
    'pages' in data &&
    Array.isArray((data as InfiniteData<MediaPage>).pages)
  );
}

/** Every downloaded copy of these photos (Media, filters, collections), by id. */
export function savedMedia(projectId: string, mediaIds: string[]): MediaItem[] {
  const wanted = new Set(mediaIds);
  const found = new Map<string, MediaItem>();
  for (const [, data] of queryClient.getQueriesData({ queryKey: projectKey(projectId) })) {
    if (!isMediaPages(data)) continue;
    data.pages.forEach((page) =>
      page.data.forEach((item) => {
        if (wanted.has(item.public_id) && !found.has(item.public_id))
          found.set(item.public_id, item);
      }),
    );
  }

  return mediaIds.map((id) => found.get(id)).filter((item) => item !== undefined);
}

/** Show the new tags on the downloaded photos at once; the next download replaces them with JobLens's. */
function showTagsOnSavedMedia(projectId: string, mediaIds: string[], add: Tag[], remove: Tag[]) {
  const ids = new Set(mediaIds);
  const removed = new Set(remove.map((tag) => tag.public_id));
  const retag = (tags: MediaTag[] = []): MediaTag[] => [
    ...tags.filter(
      (tag) =>
        !removed.has(tag.public_id) && !add.some((added) => added.public_id === tag.public_id),
    ),
    ...add.map((tag) => ({ public_id: tag.public_id, name: tag.name, archived: false })),
  ];

  queryClient.setQueriesData({ queryKey: projectKey(projectId) }, (data: unknown) =>
    isMediaPages(data)
      ? {
          ...data,
          pages: data.pages.map((page) => ({
            ...page,
            data: page.data.map((item) =>
              ids.has(item.public_id) ? { ...item, tags: retag(item.tags) } : item,
            ),
          })),
        }
      : data,
  );
}

/** Queue adding and removing tags on photos JobLens already has. Repeating it changes nothing. */
export async function tagMedia(
  projectId: string,
  mediaIds: string[],
  add: Tag[],
  remove: Tag[],
): Promise<void> {
  if (add.length === 0 && remove.length === 0) return;

  showTagsOnSavedMedia(projectId, mediaIds, add, remove);

  for (let index = 0; index < mediaIds.length; index += BATCH) {
    await queueChange('tag_media', projectId, {
      media: mediaIds.slice(index, index + BATCH),
      tags_add: add.map((tag) => tag.public_id),
      tags_remove: remove.map((tag) => tag.public_id),
      tag_names: add.map((tag) => tag.name),
    });
  }
  tagListeners.forEach((listener) => listener());
}

/** Tell the change queue what the Tags feature does when its changes are sent. */
export function registerTagChanges(): void {
  registerChangeHandler('create_tag', {
    async sent(change, response) {
      const { data } = response as { data: Tag };
      queryClient.setQueryData<Tag[]>(tagsKey(change.project_id), (list) =>
        list ? [...list.filter((tag) => tag.public_id !== data.public_id), data] : list,
      );

      return { phoneId: change.payload.local_id, publicId: data.public_id };
    },
  });
  registerChangeHandler('tag_media', {
    // Photos were tagged: counts, the grid's tag chips and any tag filter download again.
    async sent(change) {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tagsKey(change.project_id) }),
        queryClient.invalidateQueries({ queryKey: projectMediaKey(change.project_id) }),
      ]);
    },
  });
}
