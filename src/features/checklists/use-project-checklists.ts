import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { usePendingChanges } from '@/features/sync/changes';
import { useProjectQuery } from '@/features/sync/use-project-query';
import { capturesQuery } from '@/features/uploads/captures';

import { pendingAnswers, withPendingAnswers } from './pending-checklists';
import { type Checklist, downloadChecklists } from './project-checklists';

const noChecklists: Checklist[] = [];

/** A project's checklists, saved on the phone so they open offline, with answers made here laid over them. */
export function useProjectChecklists(projectId: string) {
  const { data, ...rest } = useProjectQuery({
    projectId,
    section: ['checklists'],
    download: downloadChecklists,
    whileWaiting: noChecklists,
  });
  const changes = usePendingChanges();
  const checklists = useMemo(
    () => (data && changes ? withPendingAnswers(projectId, data, changes) : data),
    [changes, data, projectId],
  );

  return { checklists, ...rest };
}

/** One checklist of a project, for its page. `undefined` while loading, `null` when it isn't there. */
export function useChecklist(projectId: string, checklistId: string) {
  const { checklists, ...rest } = useProjectChecklists(projectId);
  const checklist =
    checklists === undefined
      ? undefined
      : (checklists?.find((candidate) => candidate.public_id === checklistId) ?? null);

  return { checklist, ...rest };
}

/**
 * One item for its sheet: the item as shown, the photos taken for it on this phone that
 * JobLens hasn't accepted yet, and an answer of this phone that JobLens refused.
 */
export function useChecklistItem(projectId: string, checklistId: string, itemId: string) {
  const { checklist, ...rest } = useChecklist(projectId, checklistId);
  const changes = usePendingChanges();
  const { data: captures } = useQuery(capturesQuery);
  const item = checklist?.items.find((candidate) => candidate.public_id === itemId) ?? null;
  const index = checklist?.items.findIndex((candidate) => candidate.public_id === itemId) ?? -1;
  const waitingPhotos = (captures ?? []).filter(
    (capture) =>
      capture.checklist_item_id === itemId &&
      capture.state !== 'done' &&
      capture.state !== 'rejected',
  );
  const refused =
    pendingAnswers(projectId, changes ?? []).find(
      (change) => change.state === 'failed' && change.payload.item_id === itemId,
    ) ?? null;

  return { checklist, item, index, waitingPhotos, refused, ...rest };
}
