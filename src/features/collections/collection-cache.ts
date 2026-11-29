import { cachedSection, saveSection } from '@/features/projects/section-cache';

import type { MediaCollection } from './collections';

export const COLLECTIONS_SECTION = 'collections';

/** The section a collection's newest photos are saved under. */
export function collectionSection(collectionId: string): string {
  return `collection:${collectionId}`;
}

/** Add a collection made on this phone to the saved list, so it shows before JobLens has it. */
export async function saveLocalCollection(
  projectId: string,
  collection: MediaCollection,
): Promise<void> {
  const saved = await cachedSection<MediaCollection[]>(projectId, COLLECTIONS_SECTION);
  const list = [...(saved?.data ?? []), collection].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
  await saveSection(projectId, COLLECTIONS_SECTION, list);
}

/** JobLens created a collection made on this phone: the saved list takes the server's copy. */
export async function replaceLocalCollection(
  projectId: string,
  phoneId: string,
  created: MediaCollection,
): Promise<void> {
  const saved = await cachedSection<MediaCollection[]>(projectId, COLLECTIONS_SECTION);
  if (!saved) return;
  await saveSection(
    projectId,
    COLLECTIONS_SECTION,
    saved.data.map((collection) => (collection.public_id === phoneId ? created : collection)),
  );
}
