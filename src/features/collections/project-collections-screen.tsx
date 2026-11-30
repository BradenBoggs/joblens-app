import { useRouter } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { MediumGap, useListEdge } from '@/components/list-layout';
import { SkeletonRows } from '@/components/skeleton';
import { useCurrentProject } from '@/features/projects/project-context';
import { ProjectShell } from '@/features/projects/project-shell';
import { spacing } from '@/theme/tokens';

import { CollectionCard } from './collection-cards';
import { useCollections } from './use-collections';

/** All of a project's collections, by name, with New collection. A section of the project bar. */
export function ProjectCollectionsScreen() {
  const router = useRouter();
  const { projectId } = useCurrentProject();
  const { collections, refreshing, notice, refresh } = useCollections(projectId);
  const edge = useListEdge();

  return (
    <ProjectShell
      section="Collections"
      skeleton={
        <View style={styles.padded}>
          <SkeletonRows count={4} />
        </View>
      }
      scroll={false}
    >
      {collections === undefined ? (
        <View style={styles.padded}>
          <SkeletonRows count={4} />
        </View>
      ) : (
        <FlashList
          data={collections ?? []}
          keyExtractor={(collection) => collection.public_id}
          contentContainerStyle={[styles.content, { paddingHorizontal: edge }]}
          ItemSeparatorComponent={MediumGap}
          ListHeaderComponentStyle={styles.header}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
          }
          ListHeaderComponent={
            <View style={styles.headerContent}>
              {notice ? (
                <AppText variant="caption" muted accessibilityLiveRegion="polite">
                  {notice}
                </AppText>
              ) : null}
              <Button
                label="New collection"
                icon="plus"
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/projects/[projectId]/collections/new',
                    params: { projectId },
                  })
                }
              />
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              icon="folder"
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
    </ProjectShell>
  );
}

const styles = StyleSheet.create({
  padded: { padding: spacing.gutter },
  content: { paddingVertical: spacing.gutter, flexGrow: 1 },
  header: { marginBottom: spacing.md },
  headerContent: { gap: spacing.md },
});
