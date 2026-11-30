import { queueChange, registerChangeHandler } from '@/features/sync/changes';
import { queryClient } from '@/lib/query-client';

import { allNotificationsKey, type AppNotification, countsAs } from './notifications';

/** Read marks are the person's own, not a project's. */
const NO_PROJECT = '';

/** Mark one row read. It shows read at once and is sent when there is signal. */
export function markNotificationRead(
  notification: Pick<AppNotification, 'id' | 'kind' | 'read'>,
): Promise<void> {
  if (notification.read) return Promise.resolve();

  return queueChange('read_notification', NO_PROJECT, {
    notification_id: notification.id,
    counts_as: countsAs(notification),
  });
}

/** Mark read everything the phone has downloaded; later arrivals stay unread. */
export function markAllNotificationsRead(cutoff: number): Promise<void> {
  return queueChange('read_all_notifications', NO_PROJECT, { cutoff });
}

const refreshNotifications = async () => {
  await queryClient.invalidateQueries({ queryKey: allNotificationsKey });
};

/** Once JobLens has a read mark, the lists and counts are downloaded again. */
export function registerNotificationChanges(): void {
  registerChangeHandler('read_notification', {
    sent: refreshNotifications,
    discarded: refreshNotifications,
  });
  registerChangeHandler('read_all_notifications', {
    sent: refreshNotifications,
    discarded: refreshNotifications,
  });
}
