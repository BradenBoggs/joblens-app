import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { useMediaPages } from '@/features/media/use-media-pages';
import { isLocalId } from '@/features/sync/change-plan';
import { useCreatedId } from '@/features/sync/changes';

import { collectionsKey, downloadCollectionMediaPage } from './collections';
import { useCollections } from './use-collections';

/**
 * One collection and its photos, newest first, a page at a time. A collection made
 * on this phone has no photos on JobLens yet; once JobLens has created it, the page
 * moves to its real address.
 */
export function useCollectionMedia(projectId: string, collectionId: string) {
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
    queryKey: collectionsKey(projectId, collectionId, 'media'),
    downloadPage: (page) => downloadCollectionMediaPage(projectId, collectionId, page),
    waiting,
  });

  return {
    ...pages,
    collection: collections?.find((item) => item.public_id === collectionId),
    /** Still only on this phone, so there are no photos to show yet. */
    waiting,
  };
}
