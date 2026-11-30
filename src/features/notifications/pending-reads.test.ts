import type { PendingChange } from '@/features/sync/change-plan';

import type { AppNotification } from './notifications';
import { countsWithPendingReads, pendingReads, withPendingReads } from './pending-reads';

function change(
  kind: PendingChange['kind'],
  payload: unknown,
  state: PendingChange['state'] = 'waiting',
): PendingChange {
  return {
    id: `${kind}-${JSON.stringify(payload)}`,
    kind,
    project_id: '',
    payload,
    state,
    attempts: 0,
    next_attempt_at: 0,
    error: null,
    created_at: 0,
  } as PendingChange;
}

const row = (id: string, read = false) => ({ id, read }) as AppNotification;

describe('read marks waiting on the phone', () => {
  it('show a marked row as read and lower its counts', () => {
    const marks = pendingReads([
      change('read_notification', { notification_id: 'A', counts_as: 'mentions' }),
      change('read_notification', { notification_id: 'B', counts_as: 'photos' }, 'failed'),
    ]);

    expect(withPendingReads([row('A'), row('B')], marks).map((item) => item.read)).toEqual([
      true,
      false,
    ]);
    expect(countsWithPendingReads({ unread: 3, mentions: 1, photos: 2 }, marks)).toEqual({
      unread: 2,
      mentions: 0,
      photos: 2,
    });
  });

  it('show everything read while Mark all read waits', () => {
    const marks = pendingReads([change('read_all_notifications', { cutoff: 9 })]);

    expect(withPendingReads([row('A'), row('B')], marks).every((item) => item.read)).toBe(true);
    expect(countsWithPendingReads({ unread: 3, mentions: 1, photos: 2 }, marks)).toEqual({
      unread: 0,
      mentions: 0,
      photos: 0,
    });
  });

  it('never count below zero', () => {
    const marks = pendingReads([
      change('read_notification', { notification_id: 'A', counts_as: 'mentions' }),
    ]);

    expect(countsWithPendingReads({ unread: 0, mentions: 0, photos: 0 }, marks).unread).toBe(0);
  });
});
