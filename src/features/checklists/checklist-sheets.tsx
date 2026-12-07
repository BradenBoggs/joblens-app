import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { TextField } from '@/components/text-field';
import { useToast } from '@/components/toast';
import { SheetContent } from '@/features/collections/collection-sheets';
import { useConnection } from '@/features/connection/connection-provider';
import { ActionRow } from '@/features/media/media-sheets';
import { ApiError } from '@/lib/api';
import { queryClient } from '@/lib/query-client';
import { colors, layout, spacing } from '@/theme/tokens';

import { answerItem } from './checklist-changes';
import {
  checklistsKey,
  createTemplate,
  deleteChecklist,
  downloadTemplates,
  structureSummary,
  templatesKey,
} from './project-checklists';
import { useChecklist, useChecklistItem } from './use-project-checklists';

const NEEDS_CONNECTION = { title: 'Needs a connection.', offline: true } as const;

/** Templates for the New checklist sheet and Account › Checklist templates, saved for offline reading. */
export function useTemplates() {
  return useQuery({ queryKey: templatesKey, queryFn: downloadTemplates });
}

type ItemProps = { projectId: string; checklistId: string; itemId: string };

/** Not applicable needs a short reason, the same as the web. */
export function NotApplicableSheet({ projectId, checklistId, itemId }: ItemProps) {
  const router = useRouter();
  const { checklist, item } = useChecklistItem(projectId, checklistId, itemId);
  const [reason, setReason] = useState('');
  const save = async () => {
    if (!checklist || !item || reason.trim() === '') return;
    await answerItem(projectId, checklist, item, {
      state: 'not_applicable',
      not_applicable_reason: reason.trim(),
    });
    router.back();
  };

  return (
    <SheetContent title="Not applicable">
      {item ? (
        <AppText variant="caption" muted style={styles.subtitle}>
          {item.title}
        </AppText>
      ) : null}
      <TextField
        label="Reason"
        value={reason}
        onChangeText={setReason}
        placeholder="Slab foundation, no crawl space"
        multiline
        autoFocus
        maxLength={1000}
        autoCapitalize="sentences"
        autoComplete="off"
        textContentType="none"
        style={styles.reason}
      />
      <AppText variant="micro" muted>
        {reason.length} / 1,000
      </AppText>
      <Button
        label="Mark not applicable"
        disabled={reason.trim() === ''}
        onPress={() => void save()}
      />
    </SheetContent>
  );
}

/** ⋯ on an open checklist: Edit checklist, Save as template, Delete checklist. */
export function ChecklistMenuSheet({
  projectId,
  checklistId,
}: {
  projectId: string;
  checklistId: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { checklist } = useChecklist(projectId, checklistId);
  const online = (work: () => void) => () => {
    if (offline) {
      router.back();
      toast(NEEDS_CONNECTION);
    } else work();
  };
  const remove = () =>
    Alert.alert(
      `Delete ${checklist?.name ?? 'this checklist'}?`,
      'Its photos stay in the project’s Media.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (!checklist) return;
            try {
              await deleteChecklist(projectId, checklist);
              await queryClient.invalidateQueries({ queryKey: checklistsKey(projectId) });
              router.dismissTo({
                pathname: '/projects/[projectId]/checklists',
                params: { projectId },
              });
              toast({ title: `Deleted ${checklist.name}.` });
            } catch (error) {
              toast({
                title: 'Not deleted.',
                message: error instanceof ApiError ? error.firstError() : undefined,
              });
            }
          },
        },
      ],
    );

  return (
    <SheetContent title={checklist?.name ?? 'Checklist'}>
      <View style={styles.list}>
        <ActionRow
          icon="pencil-line"
          label="Edit checklist"
          onPress={online(() =>
            router.replace({ pathname: '/checklist-builder', params: { projectId, checklistId } }),
          )}
        />
        <ActionRow
          icon="layers"
          label="Save as template"
          onPress={online(() =>
            router.replace({
              pathname: '/projects/[projectId]/checklists/[checklistId]/save-template',
              params: { projectId, checklistId },
            }),
          )}
        />
        <ActionRow icon="trash-2" label="Delete checklist" danger onPress={online(remove)} />
      </View>
    </SheetContent>
  );
}

/** Save a checklist's items as a workspace template. Answers, notes and photos stay on the project. */
export function SaveTemplateSheet({
  projectId,
  checklistId,
}: {
  projectId: string;
  checklistId: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const { checklist } = useChecklist(projectId, checklistId);
  const [name, setName] = useState<string | null>(null);
  const [requestKey] = useState(() => Crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const shownName = name ?? checklist?.name ?? '';
  const save = async () => {
    if (!checklist) return;
    setBusy(true);
    try {
      await createTemplate(requestKey, {
        name: shownName.trim(),
        description: checklist.description,
        items: checklist.items,
      });
      await queryClient.invalidateQueries({ queryKey: templatesKey });
      router.back();
      toast({ title: `Template ${shownName.trim()} saved.` });
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.firstError() : 'Not saved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SheetContent title="Save as template">
      <TextField
        label="Template name"
        value={shownName}
        onChangeText={setName}
        error={error}
        maxLength={120}
        autoFocus
        autoCapitalize="sentences"
        autoComplete="off"
        textContentType="none"
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      {checklist ? (
        <AppText variant="micro" muted>
          {structureSummary(checklist.items)} required
        </AppText>
      ) : null}
      <Button
        label="Save template"
        busy={busy}
        disabled={shownName.trim() === ''}
        onPress={() => void save()}
      />
    </SheetContent>
  );
}

/** + on Checklists: start blank or from a template. Templates show only here, never on the project's list. */
export function NewChecklistSheet({ projectId }: { projectId: string }) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { data: templates, isPending } = useTemplates();
  const [search, setSearch] = useState('');
  const shown = (templates ?? []).filter((template) =>
    template.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const open = (template?: string) => {
    if (offline) {
      router.back();
      toast(NEEDS_CONNECTION);

      return;
    }
    router.replace({
      pathname: '/checklist-builder',
      params: { projectId, ...(template ? { template } : {}) },
    });
  };

  return (
    <SheetContent title="New checklist">
      <OptionRow icon="plus" title="Blank checklist" onPress={() => open()} />
      <AppText variant="micro" muted style={styles.heading}>
        FROM A TEMPLATE
      </AppText>
      <TextField
        label="Search templates"
        value={search}
        onChangeText={setSearch}
        placeholder="Search templates"
        autoCapitalize="none"
        autoComplete="off"
        textContentType="none"
        returnKeyType="search"
      />
      <ScrollView style={styles.templates} contentContainerStyle={styles.list}>
        {isPending ? (
          <AppText variant="caption" muted>
            Loading templates…
          </AppText>
        ) : shown.length === 0 ? (
          <AppText variant="caption" muted>
            {search ? 'No templates match.' : 'No templates yet.'}
          </AppText>
        ) : (
          shown.map((template) => (
            <OptionRow
              key={template.public_id}
              icon="layers"
              title={template.name}
              subtitle={structureSummary(template.items)}
              onPress={() => open(template.public_id)}
            />
          ))
        )}
      </ScrollView>
    </SheetContent>
  );
}

function OptionRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: 'plus' | 'layers';
  title: string;
  subtitle?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.option, pressed && styles.pressed]}
    >
      <Icon name={icon} size={20} color={colors.secondary} />
      <View style={styles.flex}>
        <AppText variant="label">{title}</AppText>
        {subtitle ? (
          <AppText variant="micro" muted>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      <Icon name="chevron-right" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  subtitle: { marginTop: -spacing.md },
  reason: { minHeight: 96, textAlignVertical: 'top' },
  list: { gap: spacing.xs },
  heading: { fontWeight: '600', letterSpacing: 0.4 },
  templates: { flexGrow: 0, maxHeight: 360 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
  },
  pressed: { backgroundColor: colors.surface },
  flex: { flex: 1 },
});
