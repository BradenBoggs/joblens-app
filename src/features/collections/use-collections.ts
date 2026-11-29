import { useEffect } from 'react';

import { useProjectSection } from '@/features/projects/use-project-section';
import type { ChangePayloads } from '@/features/sync/change-plan';
import { listChanges, runChanges, subscribeToChanges } from '@/features/sync/changes';

import { COLLECTIONS_SECTION } from './collection-cache';
import { downloadCollections, type MediaCollection } from './collections';

const noCollections: MediaCollection[] = [];

/**
 * Download the project's collections, after sending changes made on this phone
 * so the list includes them. Collections made offline that JobLens doesn't have
 * yet stay in the list, marked as waiting.
 */
async function downloadWithWaiting(projectId: string): Promise<MediaCollection[]> {
  await runChanges();
  const collections = await downloadCollections(projectId);
  const waiting = (await listChanges())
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
    });

  return [...collections, ...waiting].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}

/** The project's collections, saved on the phone so they open offline. */
export function useCollections(projectId: string) {
  const section = useProjectSection(
    projectId,
    COLLECTIONS_SECTION,
    downloadWithWaiting,
    noCollections,
  );
  const { reload } = section;

  // A collection made on this phone, or JobLens's answer to it, shows at once.
  useEffect(() => subscribeToChanges(() => void reload()), [reload]);

  return { ...section, collections: section.data };
}
