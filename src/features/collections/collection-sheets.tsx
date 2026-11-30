import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { colors, layout, spacing } from '@/theme/tokens';

import type { MediaCollection } from './collections';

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
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const taken = existingNames.some(
    (existing) => existing.trim().toLowerCase() === trimmed.toLowerCase(),
  );
  const submit = () => {
    if (trimmed === '' || taken) return;
    onCreate(trimmed);
    setName('');
  };

  return (
    <>
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        placeholder="Final walkthrough"
        maxLength={255}
        autoFocus
        returnKeyType="done"
        error={taken ? 'This project already has a collection with this name.' : null}
        onSubmitEditing={submit}
      />
      <Button label="Create collection" disabled={trimmed === '' || taken} onPress={submit} />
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
      <Row icon="add" label="New collection" onPress={onNew} />
      {(collections ?? []).map((collection) => (
        <Row
          key={collection.public_id}
          icon="albums-outline"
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
  icon: 'add' | 'albums-outline';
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
      <Ionicons name={icon} size={22} color={colors.secondary} />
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
