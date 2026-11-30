import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, layout, spacing, typography } from '@/theme/tokens';

import { initials, summaryParts, timeAgo } from './notification-text';
import type { AppNotification } from './notifications';

const TILE = 52;
const MAX_TILES = 4;

const kindIcons: Record<AppNotification['kind'], { icon: IconName; color: string }> = {
  mention: { icon: 'at-sign', color: colors.infoText },
  everyone: { icon: 'at-sign', color: colors.infoText },
  reply: { icon: 'at-sign', color: colors.infoText },
  photos: { icon: 'image', color: colors.successText },
  customer_photos: { icon: 'image', color: colors.successText },
  support: { icon: 'life-buoy', color: colors.secondary },
};

type NotificationRowProps = {
  notification: AppNotification;
  now: Date;
  onPress: () => void;
};

/** Figma "App/Notification item": who, what and where, the message or photos, and an unread dot. */
export function NotificationRow({ notification, now, onPress }: NotificationRowProps) {
  const parts = summaryParts(notification);
  const sentence = parts.map((part) => part.text).join('');
  const when = timeAgo(notification.created_at, now);
  const meta = notification.kind === 'customer_photos' ? `Guest Upload · ${when}` : when;
  const unread = !notification.read;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${sentence}. ${notification.excerpt ?? ''} ${meta}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Avatar notification={notification} />
      <View style={styles.text}>
        <AppText style={[styles.summary, !unread && styles.readText]}>
          {parts.map((part, index) => (
            <AppText
              key={index}
              style={[styles.summary, part.strong && styles.strong, !unread && styles.readText]}
            >
              {part.text}
            </AppText>
          ))}
        </AppText>
        {notification.excerpt ? (
          <View style={styles.quote}>
            <AppText style={styles.summary} numberOfLines={3}>
              {notification.excerpt}
            </AppText>
          </View>
        ) : null}
        {notification.thumbnails.length > 0 ? <PhotoStrip notification={notification} /> : null}
        <AppText variant="micro" muted>
          {meta}
        </AppText>
      </View>
      <View style={styles.dotSlot}>{unread ? <View style={styles.dot} /> : null}</View>
    </Pressable>
  );
}

function Avatar({ notification }: { notification: AppNotification }) {
  const kind = kindIcons[notification.kind];
  const letters =
    notification.kind === 'customer_photos' ? 'C' : initials(notification.actor ?? null);

  return (
    <View
      style={styles.avatarSlot}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.avatar}>
        {letters ? (
          <AppText variant="micro" style={styles.initials}>
            {letters}
          </AppText>
        ) : (
          <Icon name={kind.icon} size={16} color={colors.onDark} />
        )}
      </View>
      <View style={styles.kindBadge}>
        <Icon name={kind.icon} size={12} color={kind.color} />
      </View>
    </View>
  );
}

function PhotoStrip({ notification }: { notification: AppNotification }) {
  const shown = notification.thumbnails.slice(0, MAX_TILES);
  const more = Math.max(0, (notification.media_count ?? shown.length) - shown.length);

  return (
    <View style={styles.photos}>
      {shown.map((uri) => (
        <Image
          key={uri}
          source={{ uri }}
          style={styles.tile}
          contentFit="cover"
          recyclingKey={uri}
        />
      ))}
      {more > 0 ? (
        <View style={[styles.tile, styles.more]}>
          <AppText variant="label" style={styles.moreText}>
            +{more}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surface },
  text: { flex: 1, gap: spacing.xs },
  summary: { ...typography.label, fontWeight: '400', color: colors.text },
  strong: { fontWeight: '600' },
  readText: { color: colors.muted },
  quote: {
    alignSelf: 'flex-start',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: layout.radius,
    backgroundColor: colors.surface,
  },
  photos: { flexDirection: 'row', gap: spacing.xs },
  tile: { width: TILE, height: TILE, borderRadius: layout.radius, backgroundColor: colors.surface },
  more: { alignItems: 'center', justifyContent: 'center' },
  moreText: { color: colors.secondary },
  avatarSlot: { width: 36, height: 36 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { color: colors.onDark },
  kindBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotSlot: { width: 8, paddingTop: 6 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.brand },
});
