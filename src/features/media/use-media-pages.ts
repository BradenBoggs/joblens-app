import {
  type InfiniteData,
  type QueryKey,
  useInfiniteQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { WAITING_NOTICE } from '@/features/sync/use-project-query';
import { refreshNotice, shownData, useManualRefresh } from '@/lib/query-state';

import type { MediaItem, MediaPage } from './project-media';

/**
 * A grid of photos that loads a page at a time, newest first: the paging behind a
 * project's Media and a collection's photos. Pages already loaded are saved on the
 * phone, so the grid opens offline.
 *
 * `items` is `undefined` while loading and `null` when nothing is saved and
 * nothing could be downloaded. Nothing is downloaded while `waiting` (the project
 * or collection is still only on this phone).
 */
export function useMediaPages({
  queryKey,
  downloadPage,
  waiting,
}: {
  queryKey: QueryKey;
  downloadPage: (page: number) => Promise<MediaPage>;
  waiting: boolean;
}) {
  const queryClient = useQueryClient();
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => downloadPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => lastPage.next_page,
    enabled: !waiting,
  });
  const { refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = query;

  const { refreshing, refresh } = useManualRefresh(async () => {
    // A refetch downloads every loaded page again. Pulling to refresh goes back to the newest
    // page first (as the TanStack infinite query guide shows), so it is one request.
    queryClient.setQueryData<InfiniteData<MediaPage, number>>(queryKey, (data) =>
      data && data.pages.length > 1
        ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) }
        : data,
    );
    await refetch();
  });

  const loadMore = useCallback(() => {
    // A failed page stays as it is; scrolling to the end again retries.
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [fetchNextPage, hasNextPage, isFetchingNextPage]);

  const pages = waiting ? noPages : shownData(query);
  const items = useMemo(() => {
    if (!pages) return pages;
    // A new upload can push a photo onto the next page; show each photo once.
    const seen = new Set<string>();

    return pages.pages
      .flatMap((page) => page.data)
      .filter((item: MediaItem) => !seen.has(item.public_id) && seen.add(item.public_id));
  }, [pages]);

  return {
    items,
    notice: waiting ? WAITING_NOTICE : refreshNotice(query),
    refreshing,
    loadingMore: isFetchingNextPage,
    refresh,
    loadMore,
  };
}

const noPages: InfiniteData<MediaPage, number> = { pages: [], pageParams: [] };
