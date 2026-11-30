import type { ChangePayloads, PendingChange } from '@/features/sync/change-plan';

import type { AppNotification, UnreadCounts } from './notifications';

type ReadMarks = {
  /** Rows marked read on this phone that JobLens may not have yet. */
  ids: Set<string>;
  /** Mark all read is waiting: every downloaded row counts as read. */
  all: boolean;
  /** How much each count drops for the single marks. */
  drop: UnreadCounts;
};

/** The read marks still waiting in the change queue. */
export function pendingReads(changes: PendingChange[]): ReadMarks {
  const marks: ReadMarks = {
    ids: new Set(),
    all: false,
    drop: { unread: 0, mentions: 0, photos: 0 },
  };

  for (const change of changes) {
    if (change.state === 'failed') continue;
    if (change.kind === 'read_all_notifications') {
      marks.all = true;
    }
    if (change.kind === 'read_notification') {
      const payload = change.payload as ChangePayloads['read_notification'];
      marks.ids.add(payload.notification_id);
      marks.drop.unread += 1;
      if (payload.counts_as) marks.drop[payload.counts_as] += 1;
    }
  }

  return marks;
}

/** Downloaded rows with the phone's own read marks laid over them. */
export function withPendingReads(rows: AppNotification[], marks: ReadMarks): AppNotification[] {
  if (!marks.all && marks.ids.size === 0) return rows;

  return rows.map((row) =>
    !row.read && (marks.all || marks.ids.has(row.id)) ? { ...row, read: true } : row,
  );
}

/** Downloaded counts less what was marked read on this phone. Never below zero. */
export function countsWithPendingReads(counts: UnreadCounts, marks: ReadMarks): UnreadCounts {
  if (marks.all) return { unread: 0, mentions: 0, photos: 0 };

  return {
    unread: Math.max(0, counts.unread - marks.drop.unread),
    mentions: Math.max(0, counts.mentions - marks.drop.mentions),
    photos: Math.max(0, counts.photos - marks.drop.photos),
  };
}
