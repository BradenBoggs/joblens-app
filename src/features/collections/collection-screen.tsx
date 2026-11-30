import { useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import {
  GRID_COLUMNS,
  GRID_GAP,
  GridCell,
  GridGap,
  gridSize,
  MediaRowSkeleton,
  MediaSkeleton,
  MediaTile,
} from '@/features/media/media-grid';
import { spacing } from '@/theme/tokens';

import { useCollectionMedia } from './use-collection-media';

/**
 * One collection's photos, newest first. Pages already loaded are saved on the
 * phone so it opens offline; older pages load as you scroll.
 */
export function CollectionScreen({
  projectId,
  collectionId,
}: {
  projectId: string;
  collectionId: string;
}) {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { edge, size } = gridSize(width);
  const { collection, items, waiting, refreshing, notice, loadingMore, refresh, loadMore } =
    useCollectionMedia(projectId, collectionId);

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
        <FlashList
          data={items ?? []}
          keyExtractor={(item) => item.public_id}
          numColumns={GRID_COLUMNS}
          style={styles.list}
          contentContainerStyle={[styles.content, { paddingHorizontal: edge }]}
          ItemSeparatorComponent={GridGap}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
          }
          onEndReached={loadMore}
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
                icon="folder"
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
          ListFooterComponentStyle={styles.footer}
          renderItem={({ item, index }) => (
            <GridCell index={index}>
              <MediaTile
                item={item}
                size={size}
                onPress={() =>
                  router.push({
                    pathname: '/projects/[projectId]/media/[mediaId]',
                    params: { projectId, mediaId: item.public_id, collection: collectionId },
                  })
                }
              />
            </GridCell>
          )}
        />
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingTop: spacing.lg, paddingBottom: spacing.xxl, flexGrow: 1 },
  footer: { paddingTop: GRID_GAP },
  notice: { paddingVertical: spacing.lg },
});
