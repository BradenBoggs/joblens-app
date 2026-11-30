import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { runChanges, usePendingChanges } from '@/features/sync/changes';
import { queryClient } from '@/lib/query-client';
import { hasSettled, refreshNotice, useManualRefresh } from '@/lib/query-state';

import { groupByDay } from './notification-text';
import {
  noUnread,
  type NotificationFilter,
  notificationsQuery,
  type UnreadCounts,
  unreadCountQuery,
} from './notifications';
import { countsWithPendingReads, pendingReads, withPendingReads } from './pending-reads';

const none: never[] = [];

/** The read marks waiting on the phone, for the hooks below. */
function usePendingReads() {
  const changes = usePendingChanges();

  return useMemo(() => pendingReads(changes ?? none), [changes]);
}

/** The bell and chip counts: the saved copy, refreshed when the app comes back, less the phone's own read marks. */
export function useUnreadCounts(enabled = true): UnreadCounts {
  const { data } = useQuery({ ...unreadCountQuery, enabled });
  const marks = usePendingReads();

  return useMemo(() => countsWithPendingReads(data ?? noUnread, marks), [data, marks]);
}

/**
 * The Notifications page: one filter's rows grouped by day, the saved copy first.
 * `items` is null only while nothing is saved and the first page is loading.
 */
export function useNotifications(filter: NotificationFilter) {
  const query = useInfiniteQuery(notificationsQuery(filter));
  const counts = useUnreadCounts();
  const marks = usePendingReads();
  const { refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  const pages = query.data?.pages;
  const settled = hasSettled(query);
  const items = useMemo(() => {
    if (!pages) return settled ? [] : null;

    return groupByDay(
      withPendingReads(
        pages.flatMap((page) => page.data),
        marks,
      ),
      new Date(),
    );
  }, [pages, marks, settled]);

  const { refreshing, refresh } = useManualRefresh(async () => {
    // Read marks made on this phone go first, so the download includes them.
    await runChanges();
    await Promise.all([
      refetch(),
      queryClient.refetchQueries({ queryKey: unreadCountQuery.queryKey }),
    ]);
  });

  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return {
    items,
    counts,
    /** Mark all read covers rows up to here. Null until a page has downloaded. */
    readCutoff: pages?.[0]?.read_cutoff ?? null,
    loadingMore: isFetchingNextPage,
    loadMore,
    refreshing,
    refresh,
    notice: refreshNotice(query),
  };
}
