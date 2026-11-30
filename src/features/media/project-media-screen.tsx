import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlashList } from '@shopify/flash-list';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { BottomBar } from '@/components/shell/bottom-bar';
import { TopBar, TopBarButton, TopBarTitle } from '@/components/shell/top-bar';
import { useAddFromLibrary } from '@/features/capture/use-add-from-library';
import { CollectionTile } from '@/features/collections/collection-cards';
import { subscribeToCollectionAdds } from '@/features/collections/collection-changes';
import type { MediaCollection } from '@/features/collections/collections';
import { useCollections } from '@/features/collections/use-collections';
import { useCurrentProject } from '@/features/projects/project-context';
import { ProjectShell } from '@/features/projects/project-shell';
import type { Capture } from '@/features/uploads/captures';
import { colors, spacing } from '@/theme/tokens';

import {
  GRID_COLUMNS,
  GRID_GAP,
  GridCell,
  GridGap,
  gridSize,
  MediaRowSkeleton,
  MediaSkeleton,
  MediaTile,
  WaitingTile,
} from './media-grid';
import type { MediaItem } from './project-media';
import { useProjectMedia } from './use-project-media';

type Tile = { key: string; waiting: Capture } | { key: string; item: MediaItem };

/**
 * A project's Media section: its collections in a row, then a grid of its photos
 * and videos, newest first. Photos taken on this phone lead the grid until
 * JobLens has them. Pressing and holding a photo starts picking photos to add
 * to a collection.
 */
export function ProjectMediaScreen() {
  const router = useRouter();
  const { projectId, project, details } = useCurrentProject();
  const { width } = useWindowDimensions();
  const { items, waiting, refreshing, notice, loadingMore, refresh, loadMore } =
    useProjectMedia(projectId);
  const { collections, refresh: refreshCollections } = useCollections(projectId);
  const { addFromLibrary } = useAddFromLibrary(
    project ? { public_id: projectId, name: project.name } : null,
  );
  const [selected, setSelected] = useState<Set<string> | null>(null);

  const { edge, size } = gridSize(width);
  const selecting = selected !== null;

  const tiles: Tile[] = [
    // Photos still on the phone can't be added to a collection yet, so they step aside while selecting.
    ...(selecting ? [] : waiting).map((capture) => ({
      key: `waiting-${capture.id}`,
      waiting: capture,
    })),
    ...(items ?? []).map((item) => ({ key: item.public_id, item })),
  ];

  const toggle = (item: MediaItem) =>
    setSelected((current) => {
      const next = new Set(current ?? []);
      if (next.has(item.public_id)) next.delete(item.public_id);
      else next.add(item.public_id);

      return next;
    });

  // Adding photos to a collection ends select mode.
  useEffect(() => subscribeToCollectionAdds(() => setSelected(null)), []);

  const addSelected = () =>
    router.push({
      pathname: '/projects/[projectId]/collections/add',
      params: { projectId, media: [...(selected ?? [])].join(',') },
    });

  const openCollection = (collection: MediaCollection) =>
    router.push({
      pathname: '/projects/[projectId]/collections/[collectionId]',
      params: { projectId, collectionId: collection.public_id },
    });

  const topBar = selecting ? (
    <TopBar
      left={<TopBarButton icon="x" label="Stop selecting" onPress={() => setSelected(null)} />}
      center={
        <TopBarTitle
          title={selected.size === 0 ? 'Select photos' : `${selected.size} selected`}
          subtitle={project?.name}
        />
      }
    />
  ) : undefined;

  const bottomBar = selecting ? (
    <BottomBar>
      <View style={styles.selectBar}>
        <Button
          label="Add to collection"
          icon="folder"
          disabled={selected.size === 0}
          onPress={addSelected}
        />
      </View>
    </BottomBar>
  ) : undefined;

  const collectionCount = collections?.length ?? 0;
  const mediaCount = details?.counts.media;

  return (
    <ProjectShell
      section="Media"
      skeleton={<MediaSkeleton size={size} />}
      scroll={false}
      topBar={topBar}
      bottomBar={bottomBar}
      actions={
        <TopBarButton
          icon="cloud-upload"
          label="Upload from library"
          onPress={() => void addFromLibrary()}
        />
      }
    >
      {items === undefined ? (
        <MediaSkeleton size={size} />
      ) : (
        <FlashList
          data={tiles}
          keyExtractor={(tile) => tile.key}
          numColumns={GRID_COLUMNS}
          style={styles.list}
          contentContainerStyle={[styles.content, { paddingHorizontal: edge }]}
          ItemSeparatorComponent={GridGap}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void Promise.all([refresh(), refreshCollections()])}
            />
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            <View style={styles.header}>
              {notice ? (
                <AppText variant="caption" muted accessibilityLiveRegion="polite">
                  {notice}
                </AppText>
              ) : null}
              {!selecting && collectionCount > 0 ? (
                <View style={styles.collections}>
                  <View style={styles.headingRow}>
                    <AppText variant="barTitle" accessibilityRole="header">
                      Collections
                    </AppText>
                    <Pressable
                      accessibilityRole="link"
                      hitSlop={12}
                      onPress={() =>
                        router.push({
                          pathname: '/projects/[projectId]/collections',
                          params: { projectId },
                        })
                      }
                    >
                      <AppText variant="label" style={styles.link}>
                        See all {collectionCount}
                      </AppText>
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.collectionScroll}
                    contentContainerStyle={styles.collectionRow}
                  >
                    {(collections ?? []).map((collection) => (
                      <CollectionTile
                        key={collection.public_id}
                        collection={collection}
                        onPress={() => openCollection(collection)}
                      />
                    ))}
                  </ScrollView>
                </View>
              ) : null}
              {!selecting && (collectionCount > 0 || mediaCount !== undefined) ? (
                <View>
                  <AppText variant="heading" accessibilityRole="header">
                    All media
                  </AppText>
                  {mediaCount !== undefined ? (
                    <AppText variant="micro" muted>
                      {mediaCount} {mediaCount === 1 ? 'item' : 'items'}
                    </AppText>
                  ) : null}
                </View>
              ) : null}
              {selecting ? (
                <AppText variant="caption" muted>
                  Tap photos to pick them. Photos still uploading can be added once they reach
                  JobLens.
                </AppText>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                icon="images"
                title={items === null ? "Photos couldn't be loaded" : 'No photos yet'}
                description={
                  items === null
                    ? 'Pull down to try again when you have a connection.'
                    : 'Take the first ones with the camera button below, or upload from your library above.'
                }
              />
            </View>
          }
          ListFooterComponent={loadingMore ? <MediaRowSkeleton size={size} /> : undefined}
          ListFooterComponentStyle={styles.footer}
          renderItem={({ item: tile, index }) => (
            <GridCell index={index}>
              {'waiting' in tile ? (
                <WaitingTile capture={tile.waiting} size={size} />
              ) : (
                <MediaTile
                  item={tile.item}
                  size={size}
                  selected={selecting ? selected.has(tile.item.public_id) : null}
                  onPress={() =>
                    selecting
                      ? toggle(tile.item)
                      : router.push({
                          pathname: '/projects/[projectId]/media/[mediaId]',
                          params: { projectId, mediaId: tile.item.public_id },
                        })
                  }
                  onLongPress={
                    selecting ? undefined : () => setSelected(new Set([tile.item.public_id]))
                  }
                />
              )}
            </GridCell>
          )}
        />
      )}
    </ProjectShell>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingBottom: spacing.xxl, flexGrow: 1 },
  footer: { paddingTop: GRID_GAP },
  header: { paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.lg },
  collections: { gap: spacing.md },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  link: { color: colors.infoText },
  // The row scrolls to the screen's edge, and starts and ends on the 20 pt edge.
  collectionScroll: { marginHorizontal: -spacing.gutter },
  collectionRow: { gap: spacing.md, paddingHorizontal: spacing.gutter },
  empty: { paddingVertical: spacing.lg },
  selectBar: { flex: 1, paddingHorizontal: spacing.gutter, paddingBottom: spacing.sm },
});
