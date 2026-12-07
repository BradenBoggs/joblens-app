import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/empty-state';
import { AppShell } from '@/components/shell/app-shell';
import { ModalTopBar } from '@/components/shell/modal-top-bar';
import {
  GRID_COLUMNS,
  GridCell,
  GridGap,
  MediaRowSkeleton,
  MediaSkeleton,
  MediaTile,
  useGridSize,
} from '@/features/media/media-grid';
import { useProjectMedia } from '@/features/media/use-project-media';
import { spacing } from '@/theme/tokens';

import { answerItem } from './checklist-changes';
import { useChecklistItem } from './use-project-checklists';

/**
 * Pick photos JobLens already has in the project for one item. Attaching never copies
 * or moves a photo, and one photo can back several items.
 */
export function PickPhotosScreen({
  projectId,
  checklistId,
  itemId,
}: {
  projectId: string;
  checklistId: string;
  itemId: string;
}) {
  const router = useRouter();
  const { edge, size } = useGridSize();
  const { checklist, item } = useChecklistItem(projectId, checklistId, itemId);
  const { items, loadingMore, loadMore } = useProjectMedia(projectId);
  const attached = new Set(item?.photos.map((photo) => photo.public_id));
  const photos = (items ?? []).filter(
    (media) => media.kind === 'image' && !attached.has(media.public_id),
  );
  const [picked, setPicked] = useState<string[]>([]);
  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((candidate) => candidate !== id) : [...current, id],
    );
  const add = async () => {
    if (!checklist || !item || picked.length === 0) return;
    await answerItem(projectId, checklist, item, { photo_ids: picked });
    router.back();
  };

  return (
    <AppShell
      scroll={false}
      topBar={
        <ModalTopBar
          title="Add from project"
          subtitle={item?.title}
          confirmLabel={picked.length > 0 ? `Add ${picked.length}` : 'Add'}
          confirmDisabled={picked.length === 0}
          onConfirm={() => void add()}
        />
      }
    >
      {items === undefined ? (
        <MediaSkeleton size={size} />
      ) : (
        <FlashList
          data={photos}
          keyExtractor={(media) => media.public_id}
          numColumns={GRID_COLUMNS}
          contentContainerStyle={{ paddingHorizontal: edge, paddingTop: spacing.lg }}
          ItemSeparatorComponent={GridGap}
          onEndReached={loadMore}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={
            <View style={styles.empty}>
              <EmptyState
                icon="images"
                title={items === null ? "Photos couldn't be loaded" : 'No photos to add'}
                description={
                  items === null
                    ? 'Try again when you have a connection.'
                    : 'Photos uploaded to this project show here.'
                }
              />
            </View>
          }
          ListFooterComponent={loadingMore ? <MediaRowSkeleton size={size} /> : undefined}
          renderItem={({ item: media, index }) => (
            <GridCell index={index}>
              <MediaTile
                item={media}
                size={size}
                selected={picked.includes(media.public_id)}
                onPress={() => toggle(media.public_id)}
              />
            </GridCell>
          )}
        />
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  empty: { paddingTop: spacing.xl },
});
