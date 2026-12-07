import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { Alert, Pressable, RefreshControl, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { SmallGap, useListEdge } from '@/components/list-layout';
import { AppShell } from '@/components/shell/app-shell';
import { PageTopBar } from '@/components/shell/page-top-bar';
import { TopBarButton } from '@/components/shell/top-bar';
import { SkeletonRows } from '@/components/skeleton';
import { useToast } from '@/components/toast';
import { useConnection } from '@/features/connection/connection-provider';
import { MainTabBar } from '@/features/navigation/main-tab-bar';
import { ApiError } from '@/lib/api';
import { queryClient } from '@/lib/query-client';
import { colors, layout, spacing } from '@/theme/tokens';

import { useTemplates } from './checklist-sheets';
import {
  type ChecklistTemplate,
  deleteTemplate,
  structureSummary,
  templatesKey,
} from './project-checklists';

/** Account › Checklist templates: the workspace's templates, to edit, delete or add. Changes need a connection. */
export function ChecklistTemplatesScreen() {
  const router = useRouter();
  const toast = useToast();
  const edge = useListEdge();
  const { offline } = useConnection();
  const { data: templates, isPending, isRefetching, refetch } = useTemplates();
  const online = (work: () => void) =>
    offline ? toast({ title: 'Needs a connection.', offline: true }) : work();
  const edit = (template?: ChecklistTemplate) =>
    online(() =>
      router.push({
        pathname: '/checklist-builder',
        params: template ? { templateId: template.public_id } : {},
      }),
    );
  const remove = (template: ChecklistTemplate) =>
    Alert.alert(`Delete ${template.name}?`, 'Checklists made from it keep their items.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTemplate(template);
            await queryClient.invalidateQueries({ queryKey: templatesKey });
          } catch (error) {
            toast({
              title: 'Not deleted.',
              message: error instanceof ApiError ? error.firstError() : undefined,
            });
          }
        },
      },
    ]);
  const options = (template: ChecklistTemplate) =>
    Alert.alert(template.name, undefined, [
      { text: 'Edit template', onPress: () => edit(template) },
      {
        text: 'Delete template',
        style: 'destructive',
        onPress: () => online(() => remove(template)),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <AppShell
      scroll={false}
      topBar={
        <PageTopBar
          title="Checklist templates"
          subtitle="Account"
          actions={<TopBarButton icon="plus" label="New template" onPress={() => edit()} />}
        />
      }
      bottomBar={<MainTabBar />}
    >
      {isPending ? (
        <SkeletonRows count={4} />
      ) : (
        <FlashList
          data={templates ?? []}
          keyExtractor={(template) => template.public_id}
          contentContainerStyle={{
            paddingHorizontal: edge,
            paddingTop: spacing.lg,
            paddingBottom: spacing.xxl,
          }}
          ItemSeparatorComponent={SmallGap}
          refreshControl={
            <RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />
          }
          ListEmptyComponent={
            <EmptyState
              icon="layers"
              title={templates ? 'No templates yet' : "Templates couldn't be loaded"}
              description={
                templates
                  ? 'Tap + to make one.'
                  : 'Pull down to try again when you have a connection.'
              }
            />
          }
          renderItem={({ item: template }) => (
            <View style={styles.row}>
              <Pressable
                accessibilityRole="button"
                accessibilityHint="Edits the template"
                onPress={() => edit(template)}
                style={({ pressed }) => [styles.body, pressed && styles.pressed]}
              >
                <AppText variant="label">{template.name}</AppText>
                <AppText variant="micro" muted>
                  {structureSummary(template.items)}
                </AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Options for ${template.name}`}
                hitSlop={8}
                onPress={() => options(template)}
                style={styles.more}
              >
                <Icon name="ellipsis" size={20} color={colors.secondary} />
              </Pressable>
            </View>
          )}
        />
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
    overflow: 'hidden',
  },
  body: { flex: 1, gap: 2, padding: spacing.lg },
  pressed: { backgroundColor: colors.surface },
  more: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
