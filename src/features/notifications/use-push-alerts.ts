import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Linking } from 'react-native';

import { queryClient } from '@/lib/query-client';

import { markNotificationRead } from './notification-changes';
import { allNotificationsKey, type AppNotification } from './notifications';
import {
  type AlertTarget,
  alertTarget,
  hasAskedForAlerts,
  registerForAlerts,
  rememberAskedForAlerts,
  setAppBadge,
} from './push-alerts';
import { useUnreadCounts } from './use-notifications';

/** Taps already opened, so a screen mounting again doesn't open the same push twice. */
const handledTaps = new Set<string>();

const kindFor: Record<AlertTarget['screen'], AppNotification['kind']> = {
  chat: 'mention',
  media: 'photos',
  support: 'support',
};

/** Open what a push or a notification row points at. */
export function openAlertTarget(router: ReturnType<typeof useRouter>, target: AlertTarget): void {
  switch (target.screen) {
    case 'chat':
      router.push({
        pathname: '/projects/[projectId]/chat',
        params: { projectId: target.project_id },
      });
      break;
    case 'media':
      router.push({ pathname: '/projects/[projectId]', params: { projectId: target.project_id } });
      break;
    case 'support':
      // The app has no Support page; Support lives on the website.
      void Linking.openURL(target.url);
      break;
  }
}

/**
 * Push alerts for a signed-in member: register this phone, ask once with the
 * app's own sheet, open what a tapped push points at, refresh the list when a
 * push arrives, and keep the icon badge at the unread count.
 */
export function usePushAlerts(): void {
  const router = useRouter();
  const { unread } = useUnreadCounts();
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    void (async () => {
      try {
        await registerForAlerts();
        const { status } = await Notifications.getPermissionsAsync();
        if (
          status === Notifications.PermissionStatus.UNDETERMINED &&
          !(await hasAskedForAlerts())
        ) {
          await rememberAskedForAlerts();
          router.push('/notifications/turn-on');
        }
      } catch {
        // No signal or no push service: alerts register on the next launch.
      }
    })();
  }, [router]);

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: allNotificationsKey });
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => setAppBadge(unread), [unread]);
  // Signing out leaves this screen; the icon shouldn't keep the last member's count.
  useEffect(() => () => setAppBadge(0), []);

  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = response.notification.request.identifier;
    if (handledTaps.has(id)) return;
    handledTaps.add(id);

    const target = alertTarget(response.notification.request.content.data);
    if (!target) return;
    if (target.notification_id) {
      void markNotificationRead({
        id: target.notification_id,
        kind: kindFor[target.screen],
        read: false,
      });
    }
    openAlertTarget(router, target);
  }, [response, router]);
}
