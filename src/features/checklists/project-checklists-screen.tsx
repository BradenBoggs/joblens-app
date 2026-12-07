import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { RefreshControl, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { SmallGap, useListEdge } from '@/components/list-layout';
import { TopBarButton } from '@/components/shell/top-bar';
import { SkeletonCards } from '@/components/skeleton';
import { useCurrentProject } from '@/features/projects/project-context';
import { ProjectShell } from '@/features/projects/project-shell';
import { spacing } from '@/theme/tokens';

import { ChecklistCard } from './checklist-parts';
import { useProjectChecklists } from './use-project-checklists';

/**
 * A project's Checklists tab: one card per checklist, most recently updated first.
 * A card opens the checklist's own page; + in the top bar starts a new one.
 */
export function ProjectChecklistsScreen() {
  const router = useRouter();
  const edge = useListEdge();
  const { projectId } = useCurrentProject();
  const { checklists, refreshing, notice, refresh } = useProjectChecklists(projectId);
  const startNew = () =>
    router.push({ pathname: '/projects/[projectId]/checklists/new', params: { projectId } });

  return (
    <ProjectShell
      section="Checklists"
      skeleton={<SkeletonCards count={3} />}
      scroll={false}
      action={<TopBarButton icon="plus" label="New checklist" onPress={startNew} />}
    >
      {checklists === undefined ? (
        <SkeletonCards count={3} />
      ) : checklists === null ? (
        <EmptyState
          icon="clipboard-check"
          title="Checklists couldn't be loaded"
          description="Pull down to try again when you have a connection."
        />
      ) : (
        <FlashList
          data={checklists}
          keyExtractor={(checklist) => checklist.public_id}
          contentContainerStyle={{
            paddingHorizontal: edge,
            paddingTop: spacing.lg,
            paddingBottom: spacing.xxl,
          }}
          ItemSeparatorComponent={SmallGap}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
          }
          ListHeaderComponent={
            notice ? (
              <AppText
                variant="caption"
                muted
                accessibilityLiveRegion="polite"
                style={styles.notice}
              >
                {notice}
              </AppText>
            ) : null
          }
          ListEmptyComponent={
            <EmptyState
              icon="clipboard-check"
              title="No checklists yet"
              description="Tap + to start one."
            />
          }
          renderItem={({ item: checklist }) => (
            <ChecklistCard
              checklist={checklist}
              onPress={() =>
                router.push({
                  pathname: '/projects/[projectId]/checklists/[checklistId]',
                  params: { projectId, checklistId: checklist.public_id },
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
  notice: { paddingBottom: spacing.md },
});
