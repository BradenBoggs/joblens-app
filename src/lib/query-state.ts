import { useCallback, useState } from 'react';

import { ApiError } from './api';

/** The parts of a TanStack Query result the shared states below read. */
type QueryState = {
  data: unknown;
  error: unknown;
  isError: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  dataUpdatedAt: number;
};

/**
 * True when a query has stopped trying for now: it failed, or it is paused until
 * the phone has signal. With no data, that is when a screen stops showing a skeleton.
 */
export function hasSettled(query: QueryState): boolean {
  return query.isError || query.fetchStatus === 'paused';
}

/**
 * What screens show for a query's data: `undefined` while loading (skeleton),
 * `null` when nothing is saved and nothing could be downloaded, else the data.
 */
export function shownData<T>(query: QueryState & { data: T | undefined }): T | null | undefined {
  if (query.data !== undefined) return query.data;

  return hasSettled(query) ? null : undefined;
}

/** The line shown above saved data when it could not be refreshed, or null when it is current. */
export function refreshNotice(query: QueryState): string | null {
  const savedAt = query.dataUpdatedAt > 0 ? new Date(query.dataUpdatedAt) : null;
  const offline = `Offline. Showing what was saved${savedAt ? ` ${savedAt.toLocaleString()}` : ''}.`;

  if (query.isError) {
    const { error } = query;
    if (error instanceof ApiError && error.isOffline) return offline;
    if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
      return 'This is not available to you any more.';
    }

    return error instanceof Error ? error.message : 'This could not be refreshed.';
  }

  return query.fetchStatus === 'paused' ? offline : null;
}

/**
 * Pull-to-refresh state, as in TanStack's React Native example: the spinner shows
 * only for a refresh the member asked for, not for refreshes in the background.
 */
export function useManualRefresh(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refetch();
    } finally {
      setRefreshing(false);
    }
  }, [refetch]);

  return { refreshing, refresh };
}
