import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { runChanges, usePendingChanges } from '@/features/sync/changes';
import { capturesQuery } from '@/features/uploads/captures';
import { hasSettled, refreshNotice, useManualRefresh } from '@/lib/query-state';

import { withPendingProjects } from './pending-projects';
import { type Project, projectsQuery } from './projects';

const none: Project[] = [];

/**
 * The project list: the saved copy first, then a download when there is signal,
 * with projects and edits made on this phone shown before JobLens has them.
 * `projects` is null only while the saved copy is being read.
 */
export function useProjects() {
  const query = useQuery(projectsQuery);
  const changes = usePendingChanges();
  const { data: captures } = useQuery(capturesQuery);
  const { refetch } = query;
  const { refreshing, refresh } = useManualRefresh(async () => {
    // New projects and edits made on this phone go first, so the download includes them.
    await runChanges();
    await refetch();
  });

  // With nothing saved and no signal, the list still shows projects made on this phone.
  const downloaded = query.data ?? (hasSettled(query) ? none : null);
  const projects = useMemo(
    () => (downloaded && changes ? withPendingProjects(downloaded, changes) : null),
    [downloaded, changes],
  );

  /** Photos not yet on JobLens, per project. */
  const pendingUploads = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const capture of captures ?? []) {
      if (capture.state !== 'done') {
        counts[capture.project_public_id] = (counts[capture.project_public_id] ?? 0) + 1;
      }
    }

    return counts;
  }, [captures]);

  return { projects, pendingUploads, refreshing, notice: refreshNotice(query), refresh };
}
