import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing } from '@/theme/tokens';

import type { MediaCollection } from './collections';

type CardProps = {
  collection: MediaCollection;
  onPress: () => void;
};

/**
 * A row in the collections list (Figma "Collection Card"): a 2 × 2 cover of its
 * newest photos with "+N" on the last square, the name with a Shared or Private
 * tag, then the photo count and when it last changed.
 */
export function CollectionCard({ collection, onPress }: CardProps) {
  const covers = collection.cover_urls;
  const extra = Math.max(collection.media_count - 3, 0);
  const updated = formatUpdated(collection.updated_at);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${collection.name}, ${countLabel(collection.media_count)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.grid}>
        {[0, 1, 2, 3].map((index) => (
          <View key={index} style={styles.gridCell}>
            {index < 3 ? (
              <Cover url={covers[index]} />
            ) : extra > 0 ? (
              <View style={styles.more}>
                <AppText variant="label" style={styles.moreText}>
                  +{extra > 99 ? 99 : extra}
                </AppText>
              </View>
            ) : null}
          </View>
        ))}
      </View>
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <AppText variant="barTitle" numberOfLines={1} style={styles.title}>
            {collection.name}
          </AppText>
          <SharingTag shared={collection.is_shared} />
        </View>
        {collection.waiting ? (
          <View style={styles.meta}>
            <Ionicons name="cloud-upload-outline" size={14} color={colors.brandText} />
            <AppText variant="micro" style={styles.waiting}>
              Waiting to sync
            </AppText>
          </View>
        ) : (
          <View style={styles.meta}>
            <Ionicons name="images-outline" size={14} color={colors.muted} />
            <AppText variant="micro" muted>
              {countLabel(collection.media_count)}
            </AppText>
            {updated ? (
              <>
                <Ionicons name="time-outline" size={14} color={colors.muted} />
                <AppText variant="micro" muted>
                  Updated {updated}
                </AppText>
              </>
            ) : null}
          </View>
        )}
      </View>
    </Pressable>
  );
}

/**
 * A tile in the Collections row on Media (Figma "Collection Tile"): one large
 * cover and two small ones, with the name under it.
 */
export function CollectionTile({ collection, onPress }: CardProps) {
  const [first, second, third] = collection.cover_urls;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${collection.name}, ${countLabel(collection.media_count)}`}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}
    >
      <View style={styles.tileCovers}>
        <View style={styles.tileLarge}>
          <Cover url={first} />
          {collection.is_shared ? (
            <View style={styles.tileTag}>
              <AppText variant="micro" style={styles.sharedText}>
                Shared
              </AppText>
            </View>
          ) : null}
          {collection.waiting ? (
            <View style={styles.tileWaiting}>
              <Ionicons name="cloud-upload-outline" size={14} color={colors.onDark} />
            </View>
          ) : null}
        </View>
        <View style={styles.tileSmallColumn}>
          <View style={styles.tileSmall}>
            <Cover url={second} />
          </View>
          <View style={styles.tileSmall}>
            <Cover url={third} />
          </View>
        </View>
      </View>
      <AppText variant="label" numberOfLines={1}>
        {collection.name}
      </AppText>
    </Pressable>
  );
}

/** A cover photo, or the plain placeholder when there is none or it can't load offline. */
function Cover({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);

  return url && !failed ? (
    <Image
      source={{ uri: url }}
      style={styles.image}
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
    />
  ) : (
    <View style={styles.placeholder} />
  );
}

function SharingTag({ shared }: { shared: boolean }) {
  return (
    <View style={[styles.tag, shared ? styles.tagShared : styles.tagPrivate]}>
      <AppText variant="micro" style={shared ? styles.sharedText : styles.privateText}>
        {shared ? 'Shared' : 'Private'}
      </AppText>
    </View>
  );
}

function countLabel(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

function formatUpdated(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  if (date >= startOfToday) return 'today';
  if (startOfToday.getTime() - date.getTime() < 86_400_000) return 'yesterday';

  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

const TILE_WIDTH = 152;
const COVER = 34;

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  pressed: { backgroundColor: colors.surface },
  grid: { width: COVER * 2 + 4, flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  gridCell: {
    width: COVER,
    height: COVER,
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  more: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.muted,
  },
  moreText: { color: colors.onDark },
  text: { flex: 1, gap: spacing.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  title: { flex: 1 },
  tag: { paddingHorizontal: spacing.sm, paddingVertical: 2, borderRadius: 6, borderWidth: 1 },
  tagShared: { backgroundColor: colors.infoSoft, borderColor: colors.infoSoft },
  tagPrivate: { backgroundColor: colors.background, borderColor: colors.border },
  sharedText: { color: colors.infoText, fontWeight: '600' },
  privateText: { color: colors.text, fontWeight: '600' },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
  waiting: { color: colors.brandText },
  tile: { width: TILE_WIDTH, gap: spacing.sm },
  tilePressed: { opacity: 0.7 },
  tileCovers: { flexDirection: 'row', gap: 2, height: 100 },
  tileLarge: {
    flex: 2,
    borderTopLeftRadius: layout.radius,
    borderBottomLeftRadius: layout.radius,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  tileSmallColumn: { flex: 1, gap: 2 },
  tileSmall: { flex: 1, overflow: 'hidden', backgroundColor: colors.surface },
  tileTag: {
    position: 'absolute',
    left: spacing.sm,
    bottom: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: colors.infoSoft,
  },
  tileWaiting: {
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
  image: { width: '100%', height: '100%' },
  placeholder: { flex: 1, backgroundColor: colors.surface },
});
