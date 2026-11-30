import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { isLocalId } from '@/features/sync/change-plan';
import { runChanges, usePendingChanges } from '@/features/sync/changes';
import { capturesQuery, notUploaded } from '@/features/uploads/captures';
import { queryClient } from '@/lib/query-client';
import { hasSettled, refreshNotice, useManualRefresh } from '@/lib/query-state';

import { withPendingDetails, withPendingProjects } from './pending-projects';
import { type Project, projectDetailsQuery, projectsQuery } from './projects';

/**
 * One project for its page. It shows the saved details (or the list row) at
 * once, then downloads fresh details when there is signal. Changes made on this
 * phone show before JobLens has them.
 *
 * `project` is `undefined` while the phone is reading its saved copy and `null`
 * when the project isn't on this phone.
 * `details` is null until details have been downloaded at least once.
 * `deleted` is true once JobLens answers that the project is gone (404): it was
 * deleted, so its page says so instead of showing the old saved copy.
 */
export function useProject(publicId: string) {
  const waiting = isLocalId(publicId);
  // Made on this phone: JobLens doesn't have it yet, so there is nothing to download.
  const query = useQuery({ ...projectDetailsQuery(publicId), enabled: !waiting });
  const list = useQuery(projectsQuery);
  const changes = usePendingChanges();
  const { data: captures } = useQuery(capturesQuery);
  const { refetch } = query;
  const { refreshing, refresh } = useManualRefresh(async () => {
    if (waiting) return;
    // Edits made on this phone go first, so the download includes them.
    await runChanges();
    await refetch();
  });

  const details = useMemo(
    () => (changes ? withPendingDetails(publicId, query.data ?? null, changes) : null),
    [changes, publicId, query.data],
  );
  const listed = useMemo(
    () =>
      changes
        ? (withPendingProjects(list.data ?? [], changes).find(
            (project) => project.public_id === publicId,
          ) ?? null)
        : null,
    [changes, list.data, publicId],
  );

  const reading =
    changes === undefined ||
    (list.data === undefined && !hasSettled(list)) ||
    (!waiting && query.data === undefined && !hasSettled(query));
  const project = details ?? listed ?? (reading ? undefined : null);

  const deleted = !waiting && query.data === null;
  // A deleted project leaves the saved list too, without waiting for the next download.
  useEffect(() => {
    if (!deleted) return;
    queryClient.setQueryData<Project[]>(projectsQuery.queryKey, (saved) =>
      saved?.filter((row) => row.public_id !== publicId),
    );
  }, [deleted, publicId]);

  const notice = waiting
    ? details
      ? 'Waiting to sync. This project is created on JobLens once the phone has signal.'
      : null
    : deleted
      ? null
      : refreshNotice(query);

  return {
    project,
    deleted,
    details,
    pendingUploads: notUploaded(captures, publicId).length,
    refreshing,
    notice,
    refresh,
  };
}
