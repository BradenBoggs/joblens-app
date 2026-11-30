import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import type { TagFilter } from '@/features/media/project-media';
import { useMediaPages } from '@/features/media/use-media-pages';
import { isLocalId } from '@/features/sync/change-plan';
import { useCreatedId } from '@/features/sync/changes';

import { collectionsKey, downloadCollectionMediaPage } from './collections';
import { useCollections } from './use-collections';

/**
 * One collection and its photos, newest first, a page at a time. A collection made
 * on this phone has no photos on JobLens yet; once JobLens has created it, the page
 * moves to its real address. With tags, only the collection's photos that have
 * all of them (each filter is saved on its own).
 */
export function useCollectionMedia(projectId: string, collectionId: string, filter?: TagFilter) {
  const tagIds = filter?.tagIds ?? [];
  const router = useRouter();
  const { collections } = useCollections(projectId);
  const waiting = isLocalId(projectId) || isLocalId(collectionId);
  const createdProject = useCreatedId(projectId);
  const createdCollection = useCreatedId(collectionId);

  useEffect(() => {
    if (!waiting || !createdProject || !createdCollection) return;
    router.replace({
      pathname: '/projects/[projectId]/collections/[collectionId]',
      params: { projectId: createdProject, collectionId: createdCollection },
    });
  }, [createdCollection, createdProject, router, waiting]);

  const pages = useMediaPages({
    queryKey:
      tagIds.length > 0
        ? collectionsKey(projectId, collectionId, 'media', 'tags', [...tagIds].sort().join(','))
        : collectionsKey(projectId, collectionId, 'media'),
    downloadPage: (page) =>
      downloadCollectionMediaPage(projectId, collectionId, page, { tagIds, match: 'all' }),
    waiting,
  });

  return {
    ...pages,
    collection: collections?.find((item) => item.public_id === collectionId),
    /** Still only on this phone, so there are no photos to show yet. */
    waiting,
  };
}
