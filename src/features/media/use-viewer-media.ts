import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';

import { collectionsKey, downloadCollectionMediaPage } from '@/features/collections/collections';
import { useProject } from '@/features/projects/use-project';
import { isLocalId } from '@/features/sync/change-plan';

import { downloadMediaPage, moveMediaToTrash } from './project-media';
import { useMediaPages } from './use-media-pages';
import { projectMediaKey } from './use-project-media';

/**
 * The photos the viewer moves through: the project's Media, or one collection's
 * when it was opened from a collection. These are the pages the grid already
 * loaded, so the viewer opens offline and in the same order.
 */
export function useViewerMedia(projectId: string, mediaId: string, collectionId?: string) {
  const queryClient = useQueryClient();
  const { project } = useProject(projectId);
  const queryKey = collectionId
    ? collectionsKey(projectId, collectionId, 'media')
    : projectMediaKey(projectId);
  const pages = useMediaPages({
    queryKey,
    downloadPage: (page) =>
      collectionId
        ? downloadCollectionMediaPage(projectId, collectionId, page)
        : downloadMediaPage(projectId, page),
    waiting: isLocalId(projectId) || (collectionId !== undefined && isLocalId(collectionId)),
  });
  const items = useMemo(() => pages.items ?? [], [pages.items]);
  // The viewer moves through the photos without changing its address. The place is kept
  // too, so a photo moved to Trash (or gone after a refresh) gives way to the one now there.
  const [current, setCurrent] = useState({ id: mediaId, index: 0 });
  const loading = pages.items === undefined;
  const found = items.findIndex((item) => item.public_id === current.id);
  // Remember where the photo is, as React's "storing information from previous renders" pattern.
  if (found >= 0 && found !== current.index) setCurrent({ id: current.id, index: found });
  const index =
    found >= 0 || items.length === 0 ? found : Math.min(current.index, items.length - 1);
  const show = useCallback(
    (id: string) =>
      setCurrent({
        id,
        index: Math.max(
          0,
          items.findIndex((item) => item.public_id === id),
        ),
      }),
    [items],
  );

  /** Move one photo to Trash, then refresh every grid it showed in. */
  const moveToTrash = useCallback(
    async (id: string) => {
      await moveMediaToTrash(projectId, [id]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: projectMediaKey(projectId) }),
        queryClient.invalidateQueries({ queryKey: collectionsKey(projectId) }),
      ]);
    },
    [projectId, queryClient],
  );

  return {
    projectName: project?.name ?? null,
    items,
    index,
    item: index >= 0 ? items[index] : undefined,
    show,
    loading,
    /** Nothing is left to show. */
    empty: !loading && items.length === 0,
    loadMore: pages.loadMore,
    moveToTrash,
  };
}
