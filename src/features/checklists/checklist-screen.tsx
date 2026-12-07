import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { useListEdge } from '@/components/list-layout';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { TopBarButton } from '@/components/shell/top-bar';
import { SkeletonRows } from '@/components/skeleton';
import { ProjectTabBar } from '@/features/navigation/project-tab-bar';
import { NotificationBell } from '@/features/notifications/notification-bell';
import { useCurrentProject } from '@/features/projects/project-context';
import { ProjectShell } from '@/features/projects/project-shell';
import { capturesQuery } from '@/features/uploads/captures';
import { spacing } from '@/theme/tokens';

import { answerItem } from './checklist-changes';
import { ChecklistRow, ProgressBar, progressOf } from './checklist-parts';
import type { ChecklistItem } from './project-checklists';
import { useChecklist } from './use-project-checklists';

/**
 * One checklist, its items in order. Answers work with no signal: they show at once
 * with a small clock and are sent when the phone has signal.
 */
export function ChecklistScreen({ checklistId }: { checklistId: string }) {
  const router = useRouter();
  const edge = useListEdge();
  const { projectId, project } = useCurrentProject();
  const { checklist, refreshing, notice, refresh } = useChecklist(projectId, checklistId);
  const { data: captures } = useQuery(capturesQuery);
  const localPhotos = (itemId: string) =>
    (captures ?? []).filter(
      (capture) =>
        capture.checklist_item_id === itemId &&
        capture.state !== 'done' &&
        capture.state !== 'rejected',
    ).length;
  const itemParams = (item: ChecklistItem) => ({ projectId, checklistId, itemId: item.public_id });
  const progress = checklist ? progressOf(checklist) : null;

  return (
    <ProjectShell
      section="Checklists"
      skeleton={<SkeletonRows count={5} icon />}
      scroll={false}
      pushed
      bottomBar={<ProjectTabBar projectId={projectId} />}
      topBar={
        <PageTopBar
          title={checklist?.name ?? 'Checklist'}
          subtitle={project?.name}
          actions={
            <>
              {checklist ? (
                <TopBarButton
                  icon="ellipsis"
                  label="Checklist options"
                  onPress={() =>
                    router.push({
                      pathname: '/projects/[projectId]/checklists/[checklistId]/menu',
                      params: { projectId, checklistId },
                    })
                  }
                />
              ) : null}
              <NotificationBell />
            </>
          }
        />
      }
    >
      {checklist === undefined ? (
        <SkeletonRows count={5} icon />
      ) : checklist === null ? (
        <EmptyState
          icon="clipboard-check"
          title="This checklist isn't here any more"
          description="Someone may have deleted it. Pull down on Checklists to refresh."
        />
      ) : (
        <FlashList
          data={checklist.items}
          keyExtractor={(item) => item.public_id}
          contentContainerStyle={{ paddingHorizontal: edge, paddingBottom: spacing.xxl }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              {notice ? (
                <AppText variant="caption" muted accessibilityLiveRegion="polite">
                  {notice}
                </AppText>
              ) : null}
              <View style={styles.labels}>
                <AppText variant="label">
                  {progress?.done} of {progress?.total} done
                </AppText>
                {checklist.counts.not_applicable > 0 ? (
                  <AppText variant="micro" muted>
                    {checklist.counts.not_applicable} not applicable
                  </AppText>
                ) : null}
              </View>
              <ProgressBar
                fraction={progress?.fraction ?? 0}
                complete={
                  progress !== null && progress.total > 0 && progress.done === progress.total
                }
              />
            </View>
          }
          ListEmptyComponent={
            <EmptyState
              icon="clipboard-check"
              title="No items yet"
              description="Edit the checklist to add items."
            />
          }
          renderItem={({ item }) => (
            <ChecklistRow
              item={item}
              localPhotos={localPhotos(item.public_id)}
              onOpen={() =>
                router.push({
                  pathname: '/projects/[projectId]/checklists/[checklistId]/items/[itemId]',
                  params: itemParams(item),
                })
              }
              onDone={() => void answerItem(projectId, checklist, item, { state: 'completed' })}
              onReopen={() => void answerItem(projectId, checklist, item, { state: 'open' })}
              onNotApplicable={() =>
                router.push({
                  pathname:
                    '/projects/[projectId]/checklists/[checklistId]/items/[itemId]/not-applicable',
                  params: itemParams(item),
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
  header: { gap: spacing.sm, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  labels: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
