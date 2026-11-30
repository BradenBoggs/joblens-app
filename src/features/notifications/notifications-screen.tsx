import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { FilterChip } from '@/components/filter-chip';
import { listEdge } from '@/components/list-layout';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { TopBarButton } from '@/components/shell/top-bar';
import { Skeleton } from '@/components/skeleton';
import { webUrl } from '@/lib/api';
import { colors, spacing } from '@/theme/tokens';

import { markAllNotificationsRead, markNotificationRead } from './notification-changes';
import { NotificationRow } from './notification-row';
import {
  type AppNotification,
  type NotificationFilter,
  notificationFilters,
} from './notifications';
import { openAlertTarget } from './use-push-alerts';
import { useNotifications } from './use-notifications';

const filterLabels: Record<NotificationFilter, string> = {
  all: 'All',
  mentions: 'Mentions',
  photos: 'Photos',
  unread: 'Unread',
};

const emptyCopy: Record<NotificationFilter, { title: string; description: string }> = {
  all: {
    title: 'No notifications yet',
    description: 'Mentions, replies and new photos show here.',
  },
  mentions: {
    title: 'No mentions',
    description: 'When someone mentions or replies to you, it shows here.',
  },
  photos: {
    title: 'No new photos',
    description: 'Uploads from your team and customers show here.',
  },
  unread: {
    title: "You're all caught up",
    description: 'Nothing unread. New mentions and photos show here.',
  },
};

/** The Notifications page: filter chips, rows grouped by day, and Mark all read in the top bar. */
export function NotificationsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const { items, counts, readCutoff, loadMore, loadingMore, refreshing, refresh, notice } =
    useNotifications(filter);
  const { width } = useWindowDimensions();
  const now = new Date();

  const open = (notification: AppNotification) => {
    void markNotificationRead(notification);
    if (notification.kind === 'support') {
      // The app has no Support page; Support lives on the website.
      const url = webUrl('/support');
      if (url) openAlertTarget(router, { screen: 'support', url });

      return;
    }
    if (!notification.project) return;
    openAlertTarget(router, {
      screen: notification.chat_message_id ? 'chat' : 'media',
      project_id: notification.project.public_id,
    });
  };

  const chipCount = (chip: NotificationFilter) =>
    chip === 'all' ? 0 : chip === 'unread' ? counts.unread : counts[chip];

  return (
    <AppShell
      scroll={false}
      topBar={
        <PageTopBar
          title="Notifications"
          actions={
            counts.unread > 0 && readCutoff !== null ? (
              <TopBarButton
                icon="check-check"
                label="Mark all read"
                onPress={() => void markAllNotificationsRead(readCutoff)}
              />
            ) : null
          }
          below={
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
              accessibilityRole="tablist"
            >
              {notificationFilters.map((chip) => (
                <FilterChip
                  key={chip}
                  label={filterLabels[chip]}
                  count={chipCount(chip)}
                  selected={filter === chip}
                  onPress={() => setFilter(chip)}
                />
              ))}
            </ScrollView>
          }
        />
      }
    >
      <FlashList
        data={items ?? []}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.type}
        style={styles.list}
        contentContainerStyle={{ paddingHorizontal: listEdge(width), paddingBottom: spacing.xxl }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          notice ? (
            <AppText variant="caption" muted accessibilityLiveRegion="polite" style={styles.notice}>
              {notice}
            </AppText>
          ) : null
        }
        ListEmptyComponent={
          items === null ? (
            <NotificationsSkeleton />
          ) : (
            <EmptyState
              icon={filter === 'unread' ? 'check-check' : 'inbox'}
              title={emptyCopy[filter].title}
              description={emptyCopy[filter].description}
            />
          )
        }
        ListFooterComponent={loadingMore ? <NotificationsSkeleton count={1} /> : null}
        renderItem={({ item }) =>
          item.type === 'day' ? (
            <AppText variant="micro" muted accessibilityRole="header" style={styles.day}>
              {item.label}
            </AppText>
          ) : (
            <NotificationRow
              notification={item.notification}
              now={now}
              onPress={() => open(item.notification)}
            />
          )
        }
      />
    </AppShell>
  );
}

/** Rows in the shape of a notification: avatar, two lines and a time. */
function NotificationsSkeleton({ count = 5 }: { count?: number }) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={styles.skeleton}
    >
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.skeletonRow}>
          <Skeleton width={36} height={36} radius={18} />
          <View style={styles.skeletonText}>
            <Skeleton width="85%" />
            <Skeleton width="60%" />
            <Skeleton width={48} height={10} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.background },
  chips: { gap: spacing.sm },
  notice: { paddingTop: spacing.sm },
  day: { paddingTop: spacing.md, fontWeight: '600' },
  skeleton: { paddingTop: spacing.md },
  skeletonRow: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.md },
  skeletonText: { flex: 1, gap: spacing.sm },
});
