import { type QueryKey, useQuery } from '@tanstack/react-query';

import { refreshNotice, shownData, useManualRefresh } from '@/lib/query-state';

import { isLocalId } from './change-plan';
import { runChanges } from './changes';

export const WAITING_NOTICE =
  'Waiting to sync. This project is on JobLens once the phone has signal.';

/** The key every query about one project starts with, so they can be refreshed or removed together. */
export function projectKey(projectId: string, ...rest: QueryKey): QueryKey {
  return ['projects', projectId, ...rest];
}

/**
 * Data that belongs to one project, such as its checklists or collections. The
 * saved copy shows at once and a fresh one downloads when there is signal.
 *
 * `data` is `undefined` while loading and `null` when nothing is saved and nothing
 * could be downloaded. A project made on this phone that JobLens doesn't have yet
 * has nothing to download: it shows `whileWaiting`.
 */
export function useProjectQuery<T>({
  projectId,
  section,
  download,
  whileWaiting,
}: {
  projectId: string;
  /** The rest of the query key after the project, such as `['checklists']`. */
  section: QueryKey;
  download: (projectId: string) => Promise<T>;
  whileWaiting: T;
}) {
  const waiting = isLocalId(projectId);
  const query = useQuery({
    queryKey: projectKey(projectId, ...section),
    queryFn: () => download(projectId),
    enabled: !waiting,
  });
  const { refetch } = query;
  const { refreshing, refresh } = useManualRefresh(async () => {
    // Changes made on this phone go first, so the download includes them.
    await runChanges();
    await refetch();
  });

  return {
    data: waiting ? whileWaiting : shownData(query),
    notice: waiting ? WAITING_NOTICE : refreshNotice(query),
    refreshing,
    refresh,
  };
}
