import { type Href, useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { TopBarButton } from '@/components/shell/top-bar';
import { SkeletonRows } from '@/components/skeleton';
import { useToast } from '@/components/toast';
import { useConnection } from '@/features/connection/connection-provider';
import { useProject } from '@/features/projects/use-project';
import { layout, spacing } from '@/theme/tokens';

import { CollectionCard } from './collection-cards';
import { createCollection } from './collection-changes';
import { NewCollectionSheet } from './collection-sheets';
import { useCollections } from './use-collections';

/** All of a project's collections, by name, with New collection. Opened from Media and More. */
export function ProjectCollectionsScreen({ projectId }: { projectId: string }) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { project } = useProject(projectId);
  const { collections, refreshing, notice, refresh } = useCollections(projectId);
  const [creating, setCreating] = useState(false);

  const create = async (name: string) => {
    setCreating(false);
    await createCollection(projectId, name);
    toast({
      title: `Collection ${name} created.`,
      message: offline ? 'It syncs when you have signal.' : undefined,
      offline,
    });
  };

  return (
    <AppShell
      scroll={false}
      topBar={
        <PageTopBar
          title="Collections"
          subtitle={project?.name}
          actions={
            <TopBarButton icon="add" label="New collection" onPress={() => setCreating(true)} />
          }
        />
      }
    >
      {collections === undefined ? (
        <View style={styles.padded}>
          <SkeletonRows count={4} />
        </View>
      ) : (
        <FlatList
          data={collections ?? []}
          keyExtractor={(collection) => collection.public_id}
          contentContainerStyle={styles.content}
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
              icon="albums-outline"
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
                router.push(`/projects/${projectId}/collections/${item.public_id}` as Href)
              }
            />
          )}
        />
      )}
      <NewCollectionSheet
        visible={creating}
        existingNames={(collections ?? []).map((collection) => collection.name)}
        onClose={() => setCreating(false)}
        onCreate={(name) => void create(name)}
      />
    </AppShell>
  );
}

const styles = StyleSheet.create({
  padded: { padding: spacing.gutter },
  content: {
    width: '100%',
    maxWidth: layout.contentWidth,
    alignSelf: 'center',
    padding: spacing.gutter,
    gap: spacing.md,
    flexGrow: 1,
  },
});
