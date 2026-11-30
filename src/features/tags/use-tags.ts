import { useMemo } from 'react';

import { usePendingChanges } from '@/features/sync/changes';
import { useProjectQuery } from '@/features/sync/use-project-query';

import { withPendingTags } from './pending-tags';
import { downloadTags, type Tag } from './tags';

const noTags: Tag[] = [];

/**
 * The workspace's tags with this project's photo counts, saved on the phone so the
 * camera and Media can tag offline. Tags made on this phone show at once.
 */
export function useTags(projectId: string) {
  const section = useProjectQuery({
    projectId,
    section: ['tags'],
    download: downloadTags,
    whileWaiting: noTags,
  });
  const changes = usePendingChanges();
  const { data } = section;

  const tags = useMemo(() => {
    if (data === undefined || changes === undefined) return undefined;
    const listed = withPendingTags(projectId, data ?? [], changes);

    return data === null && listed.length === 0 ? null : listed;
  }, [changes, data, projectId]);

  return { ...section, tags };
}
