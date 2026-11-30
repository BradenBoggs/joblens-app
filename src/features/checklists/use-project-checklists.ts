import { useProjectQuery } from '@/features/sync/use-project-query';

import { type Checklist, downloadChecklists } from './project-checklists';

const noChecklists: Checklist[] = [];

/** A project's checklists, saved on the phone so they open offline. */
export function useProjectChecklists(projectId: string) {
  const { data, ...rest } = useProjectQuery({
    projectId,
    section: ['checklists'],
    download: downloadChecklists,
    whileWaiting: noChecklists,
  });

  return { checklists: data, ...rest };
}
