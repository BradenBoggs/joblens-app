import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  FlatList,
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
import { useToast } from '@/components/toast';
import { CollectionTile } from '@/features/collections/collection-cards';
import { addToCollection, createCollection } from '@/features/collections/collection-changes';
import { AddToCollectionSheet } from '@/features/collections/collection-sheets';
import type { MediaCollection } from '@/features/collections/collections';
import { useCollections } from '@/features/collections/use-collections';
import { useConnection } from '@/features/connection/connection-provider';
import { useCurrentProject } from '@/features/projects/project-context';
import { ProjectShell } from '@/features/projects/project-shell';
import type { Capture } from '@/features/uploads/captures';
import { colors, spacing } from '@/theme/tokens';

import {
  GRID_COLUMNS,
  GRID_GAP,
  gridSize,
  MediaRowSkeleton,
  MediaSkeleton,
  MediaTile,
  WaitingTile,
} from './media-grid';
import { MediaViewer } from './media-viewer';
import type { MediaItem } from './project-media';
import { useProjectMedia } from './use-project-media';

type Tile = { key: string; waiting: Capture } | { key: string; item: MediaItem };

/**
 * A project's Media section: its collections in a row, then a grid of its photos
 * and videos, newest first. Photos taken on this phone lead the grid until
 * JobLens has them. Select (or press and hold a photo) picks photos to add to a
 * collection.
 */
export function ProjectMediaScreen() {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { projectId, project, details } = useCurrentProject();
  const { width } = useWindowDimensions();
  const { items, waiting, refreshing, notice, loadingMore, refresh, loadMore } =
    useProjectMedia(projectId);
  const { collections, refresh: refreshCollections } = useCollections(projectId);
  const [viewing, setViewing] = useState<MediaItem | null>(null);
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [picking, setPicking] = useState(false);

  const { gridWidth, size } = gridSize(width);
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

  const finish = async (collection: Pick<MediaCollection, 'public_id' | 'name'>) => {
    const ids = [...(selected ?? [])];
    setPicking(false);
    setSelected(null);
    await addToCollection(projectId, ids, collection);
    toast({
      title: `Added ${ids.length} ${ids.length === 1 ? 'photo' : 'photos'} to ${collection.name}.`,
      message: offline ? 'It syncs when you have signal.' : undefined,
      offline,
    });
  };

  const openCollection = (collection: MediaCollection) =>
    router.push(`/projects/${projectId}/collections/${collection.public_id}` as Href);

  const topBar = selecting ? (
    <TopBar
      left={<TopBarButton icon="close" label="Stop selecting" onPress={() => setSelected(null)} />}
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
          icon="albums-outline"
          disabled={selected.size === 0}
          onPress={() => setPicking(true)}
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
        (items?.length ?? 0) > 0 ? (
          <TopBarButton
            icon="checkmark-circle-outline"
            label="Select photos"
            onPress={() => setSelected(new Set())}
          />
        ) : null
      }
    >
      {items === undefined ? (
        <MediaSkeleton size={size} />
      ) : (
        <FlatList
          data={tiles}
          keyExtractor={(tile) => tile.key}
          numColumns={GRID_COLUMNS}
          style={styles.list}
          contentContainerStyle={[styles.content, { width: gridWidth }]}
          columnWrapperStyle={styles.row}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void Promise.all([refresh(), refreshCollections()])}
            />
          }
          onEndReached={() => void loadMore()}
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
                      onPress={() => router.push(`/projects/${projectId}/collections` as Href)}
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
                icon="images-outline"
                title={items === null ? "Photos couldn't be loaded" : 'No photos yet'}
                description={
                  items === null
                    ? 'Pull down to try again when you have a connection.'
                    : 'Take the first ones with the camera button below.'
                }
              />
            </View>
          }
          ListFooterComponent={loadingMore ? <MediaRowSkeleton size={size} /> : undefined}
          renderItem={({ item: tile }) =>
            'waiting' in tile ? (
              <WaitingTile capture={tile.waiting} size={size} />
            ) : (
              <MediaTile
                item={tile.item}
                size={size}
                selected={selecting ? selected.has(tile.item.public_id) : null}
                onPress={() => (selecting ? toggle(tile.item) : setViewing(tile.item))}
                onLongPress={
                  selecting ? undefined : () => setSelected(new Set([tile.item.public_id]))
                }
              />
            )
          }
        />
      )}
      <MediaViewer item={viewing} onClose={() => setViewing(null)} />
      <AddToCollectionSheet
        visible={picking}
        count={selected?.size ?? 0}
        collections={collections}
        onClose={() => setPicking(false)}
        onPick={(collection) => void finish(collection)}
        onCreate={(name) =>
          void createCollection(projectId, name).then((collection) => finish(collection))
        }
      />
    </ProjectShell>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { alignSelf: 'center', gap: GRID_GAP, paddingBottom: spacing.xxl, flexGrow: 1 },
  row: { flexDirection: 'row', gap: GRID_GAP },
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
