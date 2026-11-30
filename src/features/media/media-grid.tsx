import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { Skeleton } from '@/components/skeleton';
import type { Capture } from '@/features/uploads/captures';
import { colors, layout, spacing } from '@/theme/tokens';

import type { MediaItem } from './project-media';

export const GRID_COLUMNS = 3;
/** The space between tiles, as on Figma "App · Media". */
export const GRID_GAP = 4;

/** The width of the grid (inside the 20 pt edge every page uses) and of one square tile. */
export function gridSize(windowWidth: number): { gridWidth: number; size: number } {
  const gridWidth = Math.min(windowWidth, layout.contentWidth) - spacing.gutter * 2;

  return {
    gridWidth,
    size: Math.floor((gridWidth - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS),
  };
}

type MediaTileProps = {
  item: MediaItem;
  size: number;
  onPress: () => void;
  onLongPress?: () => void;
  /** Set while picking photos: shows a check circle, filled when picked. */
  selected?: boolean | null;
};

/** One photo or video in a grid. While selecting, a tap picks it instead of opening it. */
export function MediaTile({ item, size, onPress, onLongPress, selected = null }: MediaTileProps) {
  const video = item.kind === 'video';
  const selecting = selected !== null;

  return (
    <Pressable
      accessibilityRole={selecting ? 'checkbox' : 'imagebutton'}
      accessibilityState={selecting ? { checked: selected } : undefined}
      accessibilityLabel={`${video ? 'Video' : 'Photo'}${item.taken_at ? `, ${new Date(item.taken_at).toLocaleString()}` : ''}`}
      onPress={onPress}
      onLongPress={onLongPress}
      style={[styles.tile, { width: size, height: size }]}
    >
      {item.thumbnail_url ? (
        <Image
          source={{ uri: item.thumbnail_url }}
          style={[styles.image, selected && styles.selectedImage]}
        />
      ) : (
        <Ionicons
          name={video ? 'videocam-outline' : 'image-outline'}
          size={24}
          color={colors.placeholder}
        />
      )}
      {video ? (
        <View style={styles.badge}>
          <Ionicons name="play" size={12} color={colors.onDark} />
        </View>
      ) : null}
      {selecting ? (
        <View style={[styles.check, selected && styles.checked]}>
          {selected ? <Ionicons name="checkmark" size={16} color={colors.onDark} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

/** A photo that is still only on this phone. It can't be picked until JobLens has it. */
export function WaitingTile({ capture, size }: { capture: Capture; size: number }) {
  const failed = capture.state === 'rejected';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={failed ? 'Photo not uploaded' : 'Photo waiting to upload'}
      style={[styles.tile, { width: size, height: size }]}
    >
      <Image source={{ uri: capture.file_uri }} style={[styles.image, styles.waitingImage]} />
      <View style={styles.badge}>
        <Ionicons
          name={failed ? 'alert-circle-outline' : 'cloud-upload-outline'}
          size={14}
          color={colors.onDark}
        />
      </View>
    </View>
  );
}

export function MediaSkeleton({ size }: { size: number }) {
  return (
    <View
      style={[styles.skeleton, { width: size * GRID_COLUMNS + GRID_GAP * (GRID_COLUMNS - 1) }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
    >
      {Array.from({ length: 12 }, (_, index) => (
        <Skeleton key={index} width={size} height={size} radius={0} />
      ))}
    </View>
  );
}

/** Three grey squares under the grid while the next page loads. */
export function MediaRowSkeleton({ size }: { size: number }) {
  return (
    <View style={styles.row}>
      <Skeleton width={size} height={size} radius={0} />
      <Skeleton width={size} height={size} radius={0} />
      <Skeleton width={size} height={size} radius={0} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GRID_GAP },
  tile: {
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  selectedImage: { opacity: 0.7 },
  waitingImage: { opacity: 0.6 },
  badge: {
    position: 'absolute',
    right: spacing.xs,
    bottom: spacing.xs,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(17, 24, 39, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    position: 'absolute',
    top: spacing.xs,
    right: spacing.xs,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.onDark,
    backgroundColor: 'rgba(17, 24, 39, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checked: { backgroundColor: colors.secondary, borderColor: colors.onDark },
  skeleton: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
    alignSelf: 'center',
    paddingTop: spacing.lg,
  },
});
