import type { ChangePayloads, PendingChange } from '@/features/sync/change-plan';

import type { Checklist, ChecklistItem } from './project-checklists';

type Answer = ChangePayloads['answer_checklist_item'];

/** The answer changes for one project that are still on this phone, oldest first. */
export function pendingAnswers(
  projectId: string,
  changes: PendingChange[],
): PendingChange<'answer_checklist_item'>[] {
  return changes.filter(
    (change): change is PendingChange<'answer_checklist_item'> =>
      change.kind === 'answer_checklist_item' && change.project_id === projectId,
  );
}

/** An item with an answer made on this phone laid over it. */
export function withAnswer(item: ChecklistItem, answer: Answer): ChecklistItem {
  const removed = new Set(answer.remove_photo_ids ?? []);
  const photos = item.photos.filter((photo) => !removed.has(photo.public_id));
  const state = answer.state ?? item.state;

  return {
    ...item,
    state,
    response_note: answer.response_note !== undefined ? answer.response_note : item.response_note,
    not_applicable_reason:
      state === 'not_applicable'
        ? (answer.not_applicable_reason ?? item.not_applicable_reason)
        : state === 'open'
          ? null
          : item.not_applicable_reason,
    photos,
    photo_count: photos.length + (answer.photo_ids?.length ?? 0),
    waiting: true,
  };
}

function counts(items: ChecklistItem[]): Checklist['counts'] {
  return {
    completed: items.filter((item) => item.state === 'completed').length,
    not_applicable: items.filter((item) => item.state === 'not_applicable').length,
    open: items.filter((item) => item.state === 'open').length,
  };
}

/**
 * A project's checklists with the answers made on this phone that JobLens doesn't
 * have yet laid over them, so they show at once with a waiting badge. A refused
 * answer is left off: the item shows what JobLens has.
 */
export function withPendingAnswers(
  projectId: string,
  checklists: Checklist[],
  changes: PendingChange[],
): Checklist[] {
  const answers = pendingAnswers(projectId, changes).filter((change) => change.state !== 'failed');
  if (answers.length === 0) return checklists;

  return checklists.map((checklist) => {
    const mine = answers.filter((change) => change.payload.checklist_id === checklist.public_id);
    if (mine.length === 0) return checklist;

    const items = checklist.items.map((item) =>
      mine
        .filter((change) => change.payload.item_id === item.public_id)
        .reduce((shown, change) => withAnswer(shown, change.payload), item),
    );

    return { ...checklist, items, counts: counts(items) };
  });
}

/**
 * The version to answer an item with: one more than the last answer still waiting on this
 * phone for it (each answer JobLens takes raises it by one), else the item's own version.
 * Photos the waiting answers hold back for raise it too when they attach.
 */
export function nextVersion(
  item: Pick<ChecklistItem, 'public_id' | 'version'>,
  changes: PendingChange[],
): number {
  const waiting = changes.filter(
    (change): change is PendingChange<'answer_checklist_item'> =>
      change.kind === 'answer_checklist_item' &&
      change.state !== 'failed' &&
      (change.payload as ChangePayloads['answer_checklist_item']).item_id === item.public_id,
  );
  const last = waiting.at(-1);

  return last
    ? last.payload.version + 1 + (last.payload.waits_for_captures?.length ?? 0)
    : item.version;
}
