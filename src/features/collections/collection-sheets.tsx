import { Icon } from '@/components/icon';
import { useRouter } from 'expo-router';
import { zodResolver } from '@hookform/resolvers/zod';
import { type ReactNode, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FormTextField } from '@/components/form-text-field';
import { colors, layout, spacing } from '@/theme/tokens';

import type { MediaCollection } from './collections';
import { newCollectionSchema, type NewCollectionValues } from './new-collection-schema';

/**
 * The inside of a sheet page: a title with Cancel, then the content. The sheet
 * itself is the navigator's native form sheet (`presentation: 'formSheet'`), so
 * iOS and Android draw, animate and keep it above the keyboard.
 */
export function SheetContent({ title, children }: { title: string; children: ReactNode }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.header}>
        <AppText variant="heading" accessibilityRole="header" style={styles.flex}>
          {title}
        </AppText>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.back()}>
          <AppText variant="label" style={styles.cancel}>
            Cancel
          </AppText>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

/** The name field and button for a new collection. Description, renaming and sharing are on the web. */
export function NewCollectionForm({
  existingNames,
  onCreate,
}: {
  existingNames: string[];
  onCreate: (name: string) => void;
}) {
  const schema = useMemo(() => newCollectionSchema(existingNames), [existingNames]);
  const { control, handleSubmit, reset } = useForm<NewCollectionValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '' },
    mode: 'onChange',
  });
  const submit = handleSubmit(({ name }) => {
    onCreate(name);
    reset();
  });

  return (
    <>
      <FormTextField
        control={control}
        name="name"
        label="Name"
        placeholder="Final walkthrough"
        maxLength={255}
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
      />
      <Button label="Create collection" onPress={() => void submit()} />
    </>
  );
}

type CollectionPickerProps = {
  collections: MediaCollection[] | null | undefined;
  onPick: (collection: MediaCollection) => void;
  onNew: () => void;
};

/** The project's collections to add photos to, with New collection at the top. */
export function CollectionPicker({ collections, onPick, onNew }: CollectionPickerProps) {
  return (
    <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
      <Row icon="plus" label="New collection" onPress={onNew} />
      {(collections ?? []).map((collection) => (
        <Row
          key={collection.public_id}
          icon="folders"
          label={collection.name}
          detail={
            collection.waiting
              ? 'Waiting to sync'
              : `${collection.media_count} ${collection.media_count === 1 ? 'item' : 'items'}`
          }
          onPress={() => onPick(collection)}
        />
      ))}
      {collections === null ? (
        <AppText variant="caption" muted>
          Collections aren&apos;t saved on this phone yet. Open the project once with signal.
        </AppText>
      ) : null}
    </ScrollView>
  );
}

function Row({
  icon,
  label,
  detail,
  onPress,
}: {
  icon: 'plus' | 'folders';
  label: string;
  detail?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={colors.secondary} />
      <AppText variant="label" numberOfLines={1} style={styles.flex}>
        {label}
      </AppText>
      {detail ? (
        <AppText variant="caption" muted>
          {detail}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: spacing.lg,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.gutter,
    backgroundColor: colors.background,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  cancel: { color: colors.secondary },
  list: { flexGrow: 0, maxHeight: 420 },
  listContent: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: layout.radius,
  },
  pressed: { backgroundColor: colors.surface },
});
