import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  Directions,
  GestureDetector,
  GestureHandlerRootView,
  useExclusiveGestures,
  useFlingGesture,
  useTapGesture,
} from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { Skeleton } from '@/components/skeleton';
import { colors, layout, shell, spacing } from '@/theme/tokens';

import { initials, whenAndSource } from './media-facts';
import type { MediaItem } from './project-media';
import { useViewerMedia } from './use-viewer-media';

type MediaViewerScreenProps = {
  projectId: string;
  mediaId: string;
  /** Set when the viewer was opened from a collection, so it moves through that collection's photos. */
  collectionId?: string;
};

/**
 * A photo or video full screen, over both bars. Top: close, its place in the
 * project, and ⋯ with every action. Bottom: who added it, when, and how. Swipe up
 * for details, swipe down to close, tap to hide or show the bars.
 */
export function MediaViewerScreen({ projectId, mediaId, collectionId }: MediaViewerScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { projectName, items, index, item, empty } = useViewerMedia(
    projectId,
    mediaId,
    collectionId,
  );
  const [barsShown, setBarsShown] = useState(true);
  const params = {
    projectId,
    mediaId: item?.public_id ?? mediaId,
    ...(collectionId ? { collection: collectionId } : {}),
  };

  const openDetails = () =>
    router.push({ pathname: '/projects/[projectId]/media/[mediaId]/details', params });
  const openActions = () =>
    router.push({ pathname: '/projects/[projectId]/media/[mediaId]/actions', params });

  const swipeUp = useFlingGesture({
    direction: Directions.UP,
    runOnJS: true,
    onActivate: openDetails,
  });
  const swipeDown = useFlingGesture({
    direction: Directions.DOWN,
    runOnJS: true,
    onActivate: () => router.back(),
  });
  const tap = useTapGesture({
    runOnJS: true,
    onActivate: () => setBarsShown((shown) => !shown),
  });
  const gestures = useExclusiveGestures(swipeUp, swipeDown, tap);

  // The last photo moved to Trash closes the viewer.
  useEffect(() => {
    if (empty && router.canGoBack()) router.back();
  }, [empty, router]);

  return (
    <GestureHandlerRootView style={styles.viewer}>
      <StatusBar style="light" hidden={!barsShown} />
      <GestureDetector gesture={gestures}>
        <View style={styles.stage}>
          {item ? (
            <ViewerMedia item={item} />
          ) : (
            <Skeleton height={320} radius={0} style={styles.loading} />
          )}
        </View>
      </GestureDetector>

      {barsShown ? (
        <>
          <View
            style={[
              styles.top,
              { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right },
            ]}
          >
            <BarButton icon="x" label="Close" onPress={() => router.back()} />
            <View style={styles.title}>
              {index >= 0 ? (
                <AppText variant="barTitle" style={styles.onDark}>
                  {index + 1} of {items.length}
                </AppText>
              ) : null}
              {projectName ? (
                <AppText variant="micro" numberOfLines={1} style={styles.onDarkMuted}>
                  {projectName}
                </AppText>
              ) : null}
            </View>
            <BarButton icon="ellipsis" label="Actions" onPress={openActions} disabled={!item} />
          </View>

          {item ? (
            <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.md }]}>
              <View style={styles.who}>
                <View style={styles.avatar}>
                  <AppText variant="micro" style={styles.avatarText}>
                    {initials(item.uploader_name)}
                  </AppText>
                </View>
                <View style={styles.flex}>
                  <AppText variant="label" numberOfLines={1} style={styles.onDark}>
                    {item.uploader_name ?? 'Former member'}
                  </AppText>
                  <AppText variant="caption" numberOfLines={1} style={styles.onDarkMuted}>
                    {whenAndSource(item)}
                  </AppText>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Details"
                onPress={openDetails}
                style={styles.hint}
              >
                <Icon name="chevron-up" size={16} color={colors.placeholder} />
                <AppText variant="micro" style={styles.onDarkMuted}>
                  Swipe up for details
                </AppText>
              </Pressable>
            </View>
          ) : null}
        </>
      ) : null}
    </GestureHandlerRootView>
  );
}

/** The photo fitted to the screen; a video shows its still frame. */
function ViewerMedia({ item }: { item: MediaItem }) {
  const source = item.preview_url ?? item.thumbnail_url;

  return source ? (
    <Image
      source={{ uri: source }}
      placeholder={item.thumbnail_url ? { uri: item.thumbnail_url } : undefined}
      contentFit="contain"
      recyclingKey={item.public_id}
      style={styles.media}
      accessibilityLabel={item.kind === 'video' ? 'Video still frame' : 'Photo'}
    />
  ) : (
    <View style={styles.missing}>
      <Icon name={item.kind === 'video' ? 'video' : 'image'} size={32} color={colors.placeholder} />
    </View>
  );
}

function BarButton({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={(layout.touchTarget - shell.barButton) / 2}
      onPress={onPress}
      style={({ pressed }) => [styles.barButton, pressed && styles.barButtonPressed]}
    >
      <Icon name={icon} size={shell.barIcon} color={colors.onDark} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  viewer: { flex: 1, backgroundColor: '#000000' },
  stage: { flex: 1, justifyContent: 'center' },
  media: { width: '100%', height: '100%' },
  loading: { opacity: 0.2 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    minHeight: shell.barHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: shell.barGap,
    paddingHorizontal: shell.barPadding,
    paddingBottom: spacing.sm,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  title: { flex: 1, alignItems: 'center' },
  barButton: {
    width: shell.barButton,
    height: shell.barButton,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: shell.barButton / 2,
  },
  barButtonPressed: { backgroundColor: 'rgba(255, 255, 255, 0.16)' },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: spacing.md,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.gutter,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondary,
  },
  avatarText: { color: colors.onDark, fontWeight: '600' },
  hint: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minHeight: 32,
  },
  onDark: { color: colors.onDark },
  onDarkMuted: { color: '#C9D3E1' },
});
