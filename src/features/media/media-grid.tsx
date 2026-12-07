import { Icon } from '@/components/icon';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { listEdge } from '@/components/list-layout';
import { Skeleton } from '@/components/skeleton';
import type { Capture } from '@/features/uploads/captures';
import { colors, layout, spacing } from '@/theme/tokens';

import type { MediaItem } from './project-media';

export const GRID_COLUMNS = 3;
/** The space between tiles, as on Figma "App · Media". */
export const GRID_GAP = 4;

/**
 * The space at each side of the grid (the 20 pt edge every page uses), the
 * grid's width, and the width of one square tile.
 */
export function useGridSize(): { edge: number; gridWidth: number; size: number } {
  const { width } = useWindowDimensions();
  const edge = listEdge(width);
  const gridWidth = width - edge * 2;

  return {
    edge,
    gridWidth,
    size: Math.floor((gridWidth - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS),
  };
}

/**
 * One cell of a FlashList grid. FlashList v2 has no `columnWrapperStyle` or
 * column gap: it splits the row into equal columns. Each tile is narrower than
 * its column by two thirds of a gap (`useGridSize` sizes it that way), so
 * putting it at the left, centre or right of its column leaves exactly
 * GRID_GAP between tiles and nothing at the page edges.
 */
export function GridCell({ index, children }: { index: number; children: ReactNode }) {
  const column = index % GRID_COLUMNS;
  const alignItems =
    column === 0 ? 'flex-start' : column === GRID_COLUMNS - 1 ? 'flex-end' : 'center';

  return <View style={{ alignItems }}>{children}</View>;
}

/** The space under each row of a grid (FlashList's ItemSeparatorComponent). */
export function GridGap() {
  return <View style={styles.gap} />;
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
          recyclingKey={item.public_id}
          style={[styles.image, selected && styles.selectedImage]}
        />
      ) : (
        <Icon name={video ? 'video' : 'image'} size={24} color={colors.placeholder} />
      )}
      {video ? (
        <View style={styles.badge}>
          <Icon name="play" size={12} color={colors.onDark} filled />
        </View>
      ) : null}
      {selecting ? (
        <View style={[styles.check, selected && styles.checked]}>
          {selected ? <Icon name="check" size={16} color={colors.onDark} /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

/** A photo that is still only on this phone. It can't be picked until JobLens has it. */
export function WaitingTile({ capture, size }: { capture: Capture; size: number }) {
  const failed = capture.state === 'rejected';
  const video = capture.content_type.startsWith('video/');
  // A video shows the still frame made on the phone; without one, the video icon.
  const picture = video ? capture.poster_uri : capture.file_uri;
  const kind = video ? 'Video' : 'Photo';

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={failed ? `${kind} not uploaded` : `${kind} waiting to upload`}
      style={[styles.tile, { width: size, height: size }]}
    >
      {picture ? (
        <Image
          source={{ uri: picture }}
          recyclingKey={capture.id}
          style={[styles.image, styles.waitingImage]}
        />
      ) : (
        <Icon name="video" size={24} color={colors.placeholder} />
      )}
      {video ? (
        <View style={styles.play}>
          <Icon name="play" size={12} color={colors.onDark} filled />
        </View>
      ) : null}
      <View style={styles.badge}>
        <Icon name={failed ? 'circle-alert' : 'cloud-upload'} size={14} color={colors.onDark} />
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
        <Skeleton key={index} width={size} height={size} radius={layout.radius} />
      ))}
    </View>
  );
}

/** Three grey squares under the grid while the next page loads. */
export function MediaRowSkeleton({ size }: { size: number }) {
  return (
    <View style={styles.row}>
      <Skeleton width={size} height={size} radius={layout.radius} />
      <Skeleton width={size} height={size} radius={layout.radius} />
      <Skeleton width={size} height={size} radius={layout.radius} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: GRID_GAP },
  gap: { height: GRID_GAP },
  // Rounded like the web's media tiles.
  tile: {
    borderRadius: layout.radius,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  selectedImage: { opacity: 0.7 },
  waitingImage: { opacity: 0.6 },
  play: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(17, 24, 39, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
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
