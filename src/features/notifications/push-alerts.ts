import { queryOptions, useQuery } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import { apiRequest } from '@/lib/api';
import { getDatabase } from '@/lib/database';
import { queryClient } from '@/lib/query-client';

const ASKED_KEY = 'push-alerts-asked';

// While the app is open, a push still shows as the phone's own banner. There is no in-app alert card.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type AlertsPermission = 'on' | 'off' | 'not-asked';

/** Whether this phone lets JobLens send alerts. Read again whenever the app comes back. */
export const alertsPermissionQuery = queryOptions({
  queryKey: ['push-alerts', 'permission'],
  queryFn: async (): Promise<AlertsPermission> => {
    const { status } = await Notifications.getPermissionsAsync();
    if (status === Notifications.PermissionStatus.GRANTED) return 'on';

    return status === Notifications.PermissionStatus.UNDETERMINED ? 'not-asked' : 'off';
  },
  networkMode: 'always',
  staleTime: 0,
  meta: { persist: false },
});

export function useAlertsPermission(): AlertsPermission | undefined {
  return useQuery(alertsPermissionQuery).data;
}

/** True once the "Get alerts on this phone?" sheet has been shown, so it shows only once. */
export async function hasAskedForAlerts(): Promise<boolean> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM meta WHERE key = ?',
    ASKED_KEY,
  );

  return row !== null;
}

export async function rememberAskedForAlerts(): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', ASKED_KEY, '1');
}

/**
 * Ask the phone for alerts (the system prompt), then register. When the member
 * said no before, the phone won't ask again, so this opens the app's settings.
 */
export async function turnOnAlerts(): Promise<void> {
  const current = await Notifications.getPermissionsAsync();
  if (!current.granted && !current.canAskAgain) {
    await Linking.openSettings();

    return;
  }

  await prepareAndroidChannel();
  await Notifications.requestPermissionsAsync();
  await queryClient.invalidateQueries({ queryKey: alertsPermissionQuery.queryKey });
  await registerForAlerts();
}

async function prepareAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Alerts',
    importance: AndroidImportance.HIGH,
  });
}

/** The EAS project the push address belongs to. Missing until the app is linked with `eas init`. */
function easProjectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;

  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null;
}

/**
 * Give JobLens this phone's push address when alerts are on. It belongs to the
 * sign-in on this phone, so signing out stops alerts without another call.
 * Safe to repeat: the server keeps one row per address.
 */
export async function registerForAlerts(): Promise<void> {
  const { granted } = await Notifications.getPermissionsAsync();
  const projectId = easProjectId();
  if (!granted || !projectId) return;

  await prepareAndroidChannel();
  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await apiRequest('/push-tokens', { method: 'POST', body: { token } });
}

/** Where a push or a row opens, from the `data` the server puts on each push. */
export type AlertTarget =
  | { screen: 'chat'; project_id: string; notification_id?: string }
  | { screen: 'media'; project_id: string; notification_id?: string }
  | { screen: 'support'; url: string; notification_id?: string };

export function alertTarget(data: unknown): AlertTarget | null {
  if (!data || typeof data !== 'object') return null;
  const value = data as Record<string, unknown>;
  const notificationId =
    typeof value.notification_id === 'string' ? value.notification_id : undefined;

  if (
    (value.screen === 'chat' || value.screen === 'media') &&
    typeof value.project_id === 'string'
  ) {
    return { screen: value.screen, project_id: value.project_id, notification_id: notificationId };
  }
  if (value.screen === 'support' && typeof value.url === 'string') {
    return { screen: 'support', url: value.url, notification_id: notificationId };
  }

  return null;
}

/** Keep the app icon's count in step with what is unread. */
export function setAppBadge(unread: number): void {
  void Notifications.setBadgeCountAsync(unread).catch(() => {
    // Some Android launchers have no badge; nothing to do.
  });
}
