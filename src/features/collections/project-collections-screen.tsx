import { useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { RefreshControl, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { listEdge, MediumGap } from '@/components/list-layout';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { TopBarButton } from '@/components/shell/top-bar';
import { SkeletonRows } from '@/components/skeleton';
import { useProject } from '@/features/projects/use-project';
import { spacing } from '@/theme/tokens';

import { CollectionCard } from './collection-cards';
import { useCollections } from './use-collections';

/** All of a project's collections, by name, with New collection. Opened from Media and More. */
export function ProjectCollectionsScreen({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { project } = useProject(projectId);
  const { collections, refreshing, notice, refresh } = useCollections(projectId);
  const { width } = useWindowDimensions();

  return (
    <AppShell
      scroll={false}
      topBar={
        <PageTopBar
          title="Collections"
          subtitle={project?.name}
          actions={
            <TopBarButton
              icon="plus"
              label="New collection"
              onPress={() =>
                router.push({
                  pathname: '/projects/[projectId]/collections/new',
                  params: { projectId },
                })
              }
            />
          }
        />
      }
    >
      {collections === undefined ? (
        <View style={styles.padded}>
          <SkeletonRows count={4} />
        </View>
      ) : (
        <FlashList
          data={collections ?? []}
          keyExtractor={(collection) => collection.public_id}
          contentContainerStyle={[styles.content, { paddingHorizontal: listEdge(width) }]}
          ItemSeparatorComponent={MediumGap}
          ListHeaderComponentStyle={notice ? styles.header : undefined}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
          }
          ListHeaderComponent={
            notice ? (
              <AppText variant="caption" muted accessibilityLiveRegion="polite">
                {notice}
              </AppText>
            ) : undefined
          }
          ListEmptyComponent={
            <EmptyState
              icon="folders"
              title={collections === null ? "Collections couldn't be loaded" : 'No collections yet'}
              description={
                collections === null
                  ? 'Pull down to try again when you have a connection.'
                  : 'Group photos for a room, a stage of the job or a report.'
              }
            />
          }
          renderItem={({ item }) => (
            <CollectionCard
              collection={item}
              onPress={() =>
                router.push({
                  pathname: '/projects/[projectId]/collections/[collectionId]',
                  params: { projectId, collectionId: item.public_id },
                })
              }
            />
          )}
        />
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  padded: { padding: spacing.gutter },
  content: { paddingVertical: spacing.gutter, flexGrow: 1 },
  header: { marginBottom: spacing.md },
});
