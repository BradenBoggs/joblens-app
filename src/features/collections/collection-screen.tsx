import { type Href, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import {
  GRID_COLUMNS,
  GRID_GAP,
  gridSize,
  MediaRowSkeleton,
  MediaSkeleton,
  MediaTile,
} from '@/features/media/media-grid';
import { MediaViewer } from '@/features/media/media-viewer';
import type { MediaItem, MediaPage } from '@/features/media/project-media';
import { useProjectSection } from '@/features/projects/use-project-section';
import { isLocalId } from '@/features/sync/change-plan';
import { createdId, subscribeToChanges } from '@/features/sync/changes';
import { layout, spacing } from '@/theme/tokens';

import { collectionSection } from './collection-cache';
import { downloadCollectionMediaPage } from './collections';
import { useCollections } from './use-collections';

const noMedia: MediaPage = { data: [], next_page: null };

/**
 * One collection's photos, newest first. The first page is saved on the phone so
 * it opens offline; older pages load as you scroll.
 */
export function CollectionScreen({
  projectId,
  collectionId,
}: {
  projectId: string;
  collectionId: string;
}) {
  const { width } = useWindowDimensions();
  const { gridWidth, size } = gridSize(width);
  const { collections } = useCollections(projectId);
  const collection = collections?.find((item) => item.public_id === collectionId);
  const waiting = isLocalId(collectionId);
  const router = useRouter();

  // A collection made on this phone moves to its real address once JobLens has created it.
  useEffect(() => {
    if (!waiting) return;
    const follow = () =>
      void Promise.all([createdId(projectId), createdId(collectionId)]).then(
        ([project, collection]) => {
          if (project && collection && collection !== collectionId) {
            router.replace(`/projects/${project}/collections/${collection}` as Href);
          }
        },
      );
    follow();

    return subscribeToChanges(follow);
  }, [collectionId, projectId, router, waiting]);

  const download = useCallback(
    // A collection made on this phone has no photos on JobLens to download yet.
    (project: string) =>
      waiting ? Promise.resolve(noMedia) : downloadCollectionMediaPage(project, collectionId),
    [collectionId, waiting],
  );
  const { data, refreshing, notice, refresh } = useProjectSection(
    projectId,
    collectionSection(collectionId),
    download,
    noMedia,
  );
  const [older, setOlder] = useState<MediaItem[]>([]);
  const [olderNextPage, setOlderNextPage] = useState<number | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [viewing, setViewing] = useState<MediaItem | null>(null);
  const nextPage = olderNextPage === undefined ? (data?.next_page ?? null) : olderNextPage;

  const reloadAll = async () => {
    setOlder([]);
    setOlderNextPage(undefined);
    await refresh();
  };

  const loadMore = async () => {
    if (loadingMore || nextPage === null) return;
    setLoadingMore(true);
    try {
      const page = await downloadCollectionMediaPage(projectId, collectionId, nextPage);
      setOlder((current) => [...current, ...page.data]);
      setOlderNextPage(page.next_page);
    } catch {
      // Stay on what is shown; scrolling to the end again retries.
    } finally {
      setLoadingMore(false);
    }
  };

  const items = data ? [...data.data, ...older] : data;

  return (
    <AppShell
      scroll={false}
      topBar={
        <PageTopBar
          title={collection?.name ?? 'Collection'}
          subtitle={
            collection && !collection.waiting
              ? `${collection.media_count} ${collection.media_count === 1 ? 'item' : 'items'}`
              : null
          }
        />
      }
    >
      {items === undefined ? (
        <MediaSkeleton size={size} />
      ) : (
        <FlatList
          data={items ?? []}
          keyExtractor={(item) => item.public_id}
          numColumns={GRID_COLUMNS}
          style={styles.list}
          contentContainerStyle={[styles.content, { width: gridWidth }]}
          columnWrapperStyle={styles.row}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void reloadAll()} />
          }
          onEndReached={() => void loadMore()}
          onEndReachedThreshold={0.5}
          ListHeaderComponent={
            notice && !waiting ? (
              <View style={styles.notice}>
                <AppText variant="caption" muted accessibilityLiveRegion="polite">
                  {notice}
                </AppText>
              </View>
            ) : undefined
          }
          ListEmptyComponent={
            <View style={styles.notice}>
              <EmptyState
                icon="albums-outline"
                title={
                  waiting
                    ? 'Waiting to sync'
                    : items === null
                      ? "Photos couldn't be loaded"
                      : 'No photos in this collection'
                }
                description={
                  waiting
                    ? 'This collection is saved on the phone. Its photos show here once JobLens has it.'
                    : items === null
                      ? 'Pull down to try again when you have a connection.'
                      : 'On Media, tap Select, pick photos, then Add to collection.'
                }
              />
            </View>
          }
          ListFooterComponent={loadingMore ? <MediaRowSkeleton size={size} /> : undefined}
          renderItem={({ item }) => (
            <MediaTile item={item} size={size} onPress={() => setViewing(item)} />
          )}
        />
      )}
      <MediaViewer item={viewing} onClose={() => setViewing(null)} />
    </AppShell>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: {
    alignSelf: 'center',
    maxWidth: layout.contentWidth,
    gap: GRID_GAP,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    flexGrow: 1,
  },
  row: { flexDirection: 'row', gap: GRID_GAP },
  notice: { paddingVertical: spacing.lg },
});
