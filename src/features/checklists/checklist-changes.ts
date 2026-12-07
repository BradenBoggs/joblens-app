import { type ChangePayloads } from '@/features/sync/change-plan';
import { listChanges, queueChange, registerChangeHandler } from '@/features/sync/changes';
import type { Capture } from '@/features/uploads/captures';
import { getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';

import { nextVersion } from './pending-checklists';
import { type Checklist, type ChecklistItem, checklistsKey } from './project-checklists';

type AnswerFields = Pick<
  ChangePayloads['answer_checklist_item'],
  'state' | 'response_note' | 'not_applicable_reason' | 'photo_ids' | 'remove_photo_ids'
>;

type CaptureRow = Pick<Capture, 'id' | 'state' | 'updated_at'>;

/** This item's photos taken on this phone, oldest first. */
async function itemCaptures(itemId: string): Promise<CaptureRow[]> {
  const db = await getDatabase();

  return db.getAllAsync<CaptureRow>(
    'SELECT id, state, updated_at FROM captures WHERE checklist_item_id = ? ORDER BY captured_at',
    itemId,
  );
}

const unfinished = (capture: CaptureRow) =>
  capture.state === 'waiting' || capture.state === 'uploading' || capture.state === 'checking';

/**
 * Answer a checklist item. It shows at once (see `pending-checklists.ts`) and is sent
 * when there is signal, after any photo taken for the item, so a required photo is
 * attached before Done arrives.
 */
export async function answerItem(
  projectId: string,
  checklist: Pick<Checklist, 'public_id'>,
  item: Pick<ChecklistItem, 'public_id' | 'title' | 'version'>,
  fields: AnswerFields,
): Promise<void> {
  const changes = await listChanges();
  const captures = await itemCaptures(item.public_id);
  const claimed = new Set(
    changes.flatMap((change) =>
      change.kind === 'answer_checklist_item'
        ? ((change.payload as ChangePayloads['answer_checklist_item']).waits_for_captures ?? [])
        : [],
    ),
  );
  // Photos that reached JobLens after the phone last downloaded the checklist raised the version.
  const downloadedAt = queryClient.getQueryState(checklistsKey(projectId))?.dataUpdatedAt ?? 0;
  const attachedSince = captures.filter(
    (capture) =>
      capture.state === 'done' && !claimed.has(capture.id) && capture.updated_at > downloadedAt,
  ).length;
  const waitsFor = captures
    .filter((capture) => unfinished(capture) && !claimed.has(capture.id))
    .map((capture) => capture.id);

  await queueChange('answer_checklist_item', projectId, {
    checklist_id: checklist.public_id,
    item_id: item.public_id,
    version: nextVersion(item, changes) + attachedSince,
    ...fields,
    ...(waitsFor.length > 0 ? { waits_for_captures: waitsFor } : {}),
    item_title: item.title,
  });
}

/** Tell the change queue what the Checklists feature does with its answers. */
export function registerChecklistChanges(): void {
  registerChangeHandler('answer_checklist_item', {
    // Wait for the item's photos; each one JobLens accepted raised the item's version by one.
    async prepare(change) {
      const waits = change.payload.waits_for_captures ?? [];
      if (waits.length === 0) return change;

      const captures = (await itemCaptures(change.payload.item_id)).filter((capture) =>
        waits.includes(capture.id),
      );
      if (captures.some(unfinished)) return null;
      const attached = captures.filter((capture) => capture.state === 'done').length;

      return {
        ...change,
        payload: { ...change.payload, version: change.payload.version + attached },
      };
    },
    // JobLens took the answer: the saved checklist takes its copy of the item.
    async sent(change, response) {
      const { data } = response as { data: ChecklistItem };
      queryClient.setQueryData<Checklist[]>(checklistsKey(change.project_id), (list) =>
        list?.map((checklist) =>
          checklist.public_id === change.payload.checklist_id
            ? {
                ...checklist,
                items: checklist.items.map((item) =>
                  item.public_id === data.public_id ? data : item,
                ),
              }
            : checklist,
        ),
      );
      void queryClient.invalidateQueries({ queryKey: checklistsKey(change.project_id) });
    },
    // A refused answer (someone else changed the item first): show what JobLens has.
    async discarded(change) {
      await queryClient.invalidateQueries({ queryKey: checklistsKey(change.project_id) });
    },
  });
}
