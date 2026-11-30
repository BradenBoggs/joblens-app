import { useRouter } from 'expo-router';

import { TopBarButton } from '@/components/shell/top-bar';

import { useUnreadCounts } from './use-notifications';

/** The bell at the top right of the main tabs and project sections, with the unread count. */
export function NotificationBell() {
  const router = useRouter();
  const { unread } = useUnreadCounts();

  return (
    <TopBarButton
      icon="bell"
      label="Notifications"
      badge={unread}
      onPress={() => router.push('/notifications')}
    />
  );
}
