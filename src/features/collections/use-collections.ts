import { useMemo } from 'react';

import { usePendingChanges } from '@/features/sync/changes';
import { useProjectQuery } from '@/features/sync/use-project-query';

import { downloadCollections, type MediaCollection } from './collections';
import { withPendingCollections } from './pending-collections';

const noCollections: MediaCollection[] = [];

/**
 * The project's collections, saved on the phone so they open offline. Collections
 * made on this phone show at once, marked as waiting until JobLens has them.
 */
export function useCollections(projectId: string) {
  const section = useProjectQuery({
    projectId,
    section: ['collections'],
    download: downloadCollections,
    whileWaiting: noCollections,
  });
  const changes = usePendingChanges();
  const { data } = section;

  const collections = useMemo(() => {
    if (data === undefined || changes === undefined) return undefined;
    const waiting = withPendingCollections(projectId, data ?? [], changes);

    // Nothing downloaded and nothing made here: the list couldn't be loaded.
    return data === null && waiting.length === 0 ? null : waiting;
  }, [changes, data, projectId]);

  return { ...section, collections };
}
