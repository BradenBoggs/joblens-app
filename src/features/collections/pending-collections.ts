import type { ChangePayloads, PendingChange } from '@/features/sync/change-plan';

import type { MediaCollection } from './collections';

/**
 * A project's collections with the ones made on this phone that JobLens doesn't
 * have yet, marked as waiting, in the list's order (by name).
 */
export function withPendingCollections(
  projectId: string,
  collections: MediaCollection[],
  changes: PendingChange[],
): MediaCollection[] {
  const listed = new Set(collections.map((collection) => collection.public_id));
  const waiting = changes
    .filter((change) => change.kind === 'create_collection' && change.project_id === projectId)
    .map((change) => {
      const payload = change.payload as ChangePayloads['create_collection'];
      const now = new Date(change.created_at).toISOString();

      return {
        public_id: payload.local_id,
        name: payload.name,
        description: null,
        is_shared: false,
        media_count: 0,
        created_at: now,
        updated_at: now,
        cover_urls: [],
        waiting: true,
      } satisfies MediaCollection;
    })
    .filter((collection) => !listed.has(collection.public_id));

  return [...collections, ...waiting].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}
