import { useQuery } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { AppShell } from '@/components/shell/app-shell';
import { ModalTopBar } from '@/components/shell/modal-top-bar';
import { SkeletonRows } from '@/components/skeleton';
import { useToast } from '@/components/toast';
import { useConnection } from '@/features/connection/connection-provider';
import { ApiError } from '@/lib/api';
import { queryClient } from '@/lib/query-client';
import { colors, layout, spacing, typography } from '@/theme/tokens';

import { type Draft, draftItem, draftProblem, structureOf, useBuilder } from './builder-state';
import {
  type Checklist,
  checklistsKey,
  createChecklist,
  createTemplate,
  downloadTemplates,
  templatesKey,
  updateChecklist,
  updateTemplate,
} from './project-checklists';

export type BuilderParams = {
  /** Building a project's checklist. Without it, a workspace template. */
  projectId?: string;
  /** Editing this checklist. */
  checklistId?: string;
  /** A new checklist starts from this template's items. */
  template?: string;
  /** Editing this template. */
  templateId?: string;
};

const blank: Draft = { name: '', description: '', items: [] };

/**
 * The full-screen builder for a checklist or a template: name and description at the
 * top, items below. Tap an item to edit it; type a title and press return to add the
 * next. Saving needs a connection, the same as on the web.
 */
export function ChecklistBuilderScreen({
  projectId,
  checklistId,
  template,
  templateId,
}: BuilderParams) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { draft, setDraft, start, changed } = useBuilder();
  const { data: templates } = useQuery({ queryKey: templatesKey, queryFn: downloadTemplates });
  const [requestKey] = useState(() => Crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const forTemplate = projectId === undefined;
  const checklist =
    projectId && checklistId
      ? queryClient
          .getQueryData<Checklist[]>(checklistsKey(projectId))
          ?.find((candidate) => candidate.public_id === checklistId)
      : undefined;
  const source = templates?.find((candidate) => candidate.public_id === (templateId ?? template));

  useEffect(() => {
    if (draft) return;
    if (checklistId) {
      if (checklist)
        start({
          name: checklist.name,
          description: checklist.description ?? '',
          items: checklist.items.map((item) =>
            draftItem({
              public_id: item.public_id,
              version: item.version,
              title: item.title,
              instructions: item.instructions,
              photo_required: item.photo_required,
            }),
          ),
        });
    } else if (templateId || template) {
      if (source)
        start({
          name: source.name,
          description: source.description ?? '',
          items: source.items.map((item) => draftItem(item)),
        });
    } else start(blank);
  }, [checklist, checklistId, draft, source, start, template, templateId]);

  const editing = Boolean(checklistId || templateId);
  const title = `${editing ? 'Edit' : 'New'} ${forTemplate ? 'template' : 'checklist'}`;
  const close = () => {
    if (!changed) return router.back();
    Alert.alert('Discard changes?', undefined, [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };
  const save = async () => {
    if (!draft) return;
    const problem = draftProblem(draft, !checklistId);
    if (problem) return setError(problem);
    if (offline) return toast({ title: 'Needs a connection.', offline: true });
    setBusy(true);
    setError(null);
    try {
      const structure = structureOf(draft);
      if (projectId) {
        const saved = checklist
          ? await updateChecklist(projectId, checklist, structure)
          : await createChecklist(projectId, requestKey, structure);
        await queryClient.invalidateQueries({ queryKey: checklistsKey(projectId) });
        if (checklist) router.back();
        else
          router.replace({
            pathname: '/projects/[projectId]/checklists/[checklistId]',
            params: { projectId, checklistId: saved.public_id },
          });
      } else {
        if (source && templateId) await updateTemplate(source, structure);
        else await createTemplate(requestKey, structure);
        await queryClient.invalidateQueries({ queryKey: templatesKey });
        router.back();
      }
    } catch (saveError) {
      setError(saveError instanceof ApiError ? saveError.firstError() : 'Not saved. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const addItem = () => {
    const titleText = newTitle.trim();
    if (titleText === '') return;
    setDraft((current) => ({
      ...current,
      items: [
        ...current.items,
        draftItem({ title: titleText, instructions: null, photo_required: false }),
      ],
    }));
    setNewTitle('');
  };

  return (
    <AppShell
      topBar={
        <ModalTopBar
          title={title}
          subtitle={editing ? 'Editing' : null}
          confirmLabel={busy ? 'Saving…' : 'Save'}
          confirmDisabled={busy || !draft}
          onConfirm={() => void save()}
          onClose={close}
        />
      }
    >
      {!draft ? (
        <SkeletonRows count={5} />
      ) : (
        <View style={styles.content}>
          <TextInput
            value={draft.name}
            onChangeText={(name) => setDraft((current) => ({ ...current, name }))}
            placeholder={forTemplate ? 'Template name' : 'Checklist name'}
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Name"
            maxLength={120}
            autoFocus={!editing && !template}
            autoCapitalize="sentences"
            style={styles.name}
          />
          <TextInput
            value={draft.description}
            onChangeText={(description) => setDraft((current) => ({ ...current, description }))}
            placeholder="Add a description"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Description"
            maxLength={2000}
            multiline
            style={styles.description}
          />
          {error ? (
            <AppText variant="caption" style={styles.error} accessibilityLiveRegion="polite">
              {error}
            </AppText>
          ) : null}

          <View>
            {draft.items.map((item, index) => (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityHint="Edit, move or delete this item"
                onPress={() =>
                  router.push({ pathname: '/checklist-builder/item', params: { key: item.key } })
                }
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <AppText variant="caption" muted style={styles.number}>
                  {index + 1}
                </AppText>
                <View style={styles.rowText}>
                  <AppText variant="label">{item.title}</AppText>
                  {item.instructions ? (
                    <AppText variant="micro" muted numberOfLines={1}>
                      {item.instructions}
                    </AppText>
                  ) : null}
                </View>
                {item.photo_required ? (
                  <Icon name="camera" size={16} color={colors.infoText} />
                ) : null}
              </Pressable>
            ))}
            <View style={styles.row}>
              <Icon name="plus" size={18} color={colors.infoText} />
              <TextInput
                value={newTitle}
                onChangeText={setNewTitle}
                placeholder="Add item"
                placeholderTextColor={colors.infoText}
                accessibilityLabel="New item title"
                maxLength={200}
                autoCapitalize="sentences"
                returnKeyType="next"
                submitBehavior="submit"
                onSubmitEditing={addItem}
                onBlur={addItem}
                style={styles.addInput}
              />
            </View>
          </View>
        </View>
      )}
    </AppShell>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
  name: { ...typography.heading, color: colors.text, paddingVertical: spacing.xs },
  description: { ...typography.caption, color: colors.text, paddingVertical: 0 },
  error: { color: colors.danger },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget + 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surface },
  number: { width: 20, textAlign: 'center' },
  rowText: { flex: 1, gap: 2, paddingVertical: spacing.sm },
  addInput: { ...typography.body, flex: 1, color: colors.text, paddingVertical: spacing.sm },
});
