import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { subscribeToTagging } from '@/features/tags/tag-changes';
import { ChipRow, FilterChip } from '@/features/tags/tag-chips';
import { mostUsed } from '@/features/tags/tags';
import { useTags } from '@/features/tags/use-tags';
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
import { MediaViewer } from './media-viewer';
import type { MediaItem, TagFilter } from './project-media';
import { useProjectMedia } from './use-project-media';

type Tile = { key: string; waiting: Capture } | { key: string; item: MediaItem };

/** How many of the project's most-used tags the row above the grid offers. */
const ROW_TAGS = 12;

/**
 * A project's Media section: its collections in a row, a row of its most-used
 * tags to narrow the grid, then its photos and videos, newest first. Photos
 * taken on this phone lead the grid until JobLens has them. Pressing and
 * holding a photo starts picking photos to tag or add to a collection.
 */
export function ProjectMediaScreen() {
  const router = useRouter();
  const { projectId, project, details } = useCurrentProject();
  const { width } = useWindowDimensions();
  // The tag filter lives in the address, so the All tags sheet can set it.
  const params = useLocalSearchParams<{ tags?: string; match?: string }>();
  const filter: TagFilter = {
    tagIds: params.tags ? params.tags.split(',').filter(Boolean) : [],
    match: params.match === 'any' ? 'any' : 'all',
  };
  const filtering = filter.tagIds.length > 0;
  const { items, waiting, refreshing, notice, loadingMore, refresh, loadMore } = useProjectMedia(
    projectId,
    filter,
  );
  const { collections, refresh: refreshCollections } = useCollections(projectId);
  const { tags, refresh: refreshTags } = useTags(projectId);
  const savedTags = (tags ?? []).filter((tag) => !tag.waiting);
  const { addFromLibrary } = useAddFromLibrary(
    project ? { public_id: projectId, name: project.name } : null,
  );
  const [viewing, setViewing] = useState<MediaItem | null>(null);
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

  // Adding photos to a collection, or tagging them, ends select mode.
  useEffect(() => subscribeToCollectionAdds(() => setSelected(null)), []);
  useEffect(() => subscribeToTagging(() => setSelected(null)), []);

  const setFilter = (tagIds: string[]) =>
    router.setParams({ tags: tagIds.join(','), match: filter.match });
  const toggleFilter = (tagId: string) =>
    setFilter(
      filter.tagIds.includes(tagId)
        ? filter.tagIds.filter((id) => id !== tagId)
        : [...filter.tagIds, tagId],
    );
  const filterTags = filter.tagIds
    .map((id) => savedTags.find((tag) => tag.public_id === id))
    .filter((tag) => tag !== undefined);
  const rowTags = [
    ...filterTags,
    ...mostUsed(savedTags.filter((tag) => !filter.tagIds.includes(tag.public_id))).slice(
      0,
      ROW_TAGS,
    ),
  ];

  const openAllTags = () =>
    router.push({
      pathname: '/projects/[projectId]/tags',
      params: { projectId, tags: filter.tagIds.join(','), match: filter.match },
    });

  const tagSelected = () =>
    router.push({
      pathname: '/projects/[projectId]/tags/apply',
      params: { projectId, media: [...(selected ?? [])].join(',') },
    });

  const openViewerTag = (item: MediaItem) => {
    setViewing(null);
    router.push({
      pathname: '/projects/[projectId]/tags/apply',
      params: { projectId, media: item.public_id },
    });
  };

  const showTag = (tagId: string) => {
    setViewing(null);
    setFilter([tagId]);
  };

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
        <View style={styles.flex}>
          <Button
            label="Tag"
            icon="tag"
            variant="secondary"
            disabled={selected.size === 0}
            onPress={tagSelected}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="Add to collection"
            icon="folder"
            disabled={selected.size === 0}
            onPress={addSelected}
          />
        </View>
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
              onRefresh={() => void Promise.all([refresh(), refreshCollections(), refreshTags()])}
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
              {!selecting && !filtering && collectionCount > 0 ? (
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
              {!selecting && savedTags.length > 0 ? (
                <ChipRow>
                  <FilterChip
                    label="Tags"
                    icon="tag"
                    count={savedTags.length}
                    onPress={openAllTags}
                  />
                  <FilterChip
                    label="All"
                    count={mediaCount}
                    selected={!filtering}
                    onPress={() => setFilter([])}
                  />
                  {rowTags.map((tag) => (
                    <FilterChip
                      key={tag.public_id}
                      label={tag.name}
                      count={tag.media_count}
                      selected={filter.tagIds.includes(tag.public_id)}
                      onPress={() => toggleFilter(tag.public_id)}
                    />
                  ))}
                </ChipRow>
              ) : null}
              {!selecting && filtering ? (
                <View style={styles.headingRow}>
                  <AppText variant="barTitle" accessibilityRole="header" style={styles.flex}>
                    {filterTags.length > 0
                      ? filterTags
                          .map((tag) => tag.name)
                          .join(filter.match === 'any' ? ' or ' : ' · ')
                      : 'Tagged photos'}
                  </AppText>
                  <Pressable accessibilityRole="button" hitSlop={12} onPress={() => setFilter([])}>
                    <AppText variant="label" style={styles.link}>
                      Clear
                    </AppText>
                  </Pressable>
                </View>
              ) : null}
              {!selecting && !filtering && (collectionCount > 0 || mediaCount !== undefined) ? (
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
                  Tap photos to pick them. Photos still uploading can be tagged or added once they
                  reach JobLens.
                </AppText>
              ) : null}
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                icon="images"
                title={
                  items === null
                    ? "Photos couldn't be loaded"
                    : filtering
                      ? 'No photos with these tags'
                      : 'No photos yet'
                }
                description={
                  items === null
                    ? filtering
                      ? 'Finding photos by tag needs a connection the first time.'
                      : 'Pull down to try again when you have a connection.'
                    : filtering
                      ? 'Tap Clear to see every photo.'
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
                  onPress={() => (selecting ? toggle(tile.item) : setViewing(tile.item))}
                  onLongPress={
                    selecting ? undefined : () => setSelected(new Set([tile.item.public_id]))
                  }
                />
              )}
            </GridCell>
          )}
        />
      )}
      <MediaViewer
        item={viewing}
        onClose={() => setViewing(null)}
        onAddTag={openViewerTag}
        onShowTag={showTag}
      />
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
  selectBar: {
    flex: 1,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.sm,
  },
  flex: { flex: 1 },
});
