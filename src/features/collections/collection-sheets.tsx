import Ionicons from '@expo/vector-icons/Ionicons';
import { type ReactNode, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { colors, layout, spacing } from '@/theme/tokens';

import type { MediaCollection } from './collections';

/**
 * A sheet that rises from the bottom over the page, closed by tapping outside or
 * Cancel. The backdrop fades in while the sheet slides up, and the sheet rides
 * on top of the keyboard while its field is in use.
 */
function Sheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView style={styles.backdrop} behavior="padding">
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onClose}
        />
        <Animated.View
          entering={SlideInDown.duration(250)}
          style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}
        >
          <View style={styles.header}>
            <AppText variant="heading" accessibilityRole="header" style={styles.flex}>
              {title}
            </AppText>
            <Pressable accessibilityRole="button" hitSlop={12} onPress={onClose}>
              <AppText variant="label" style={styles.cancel}>
                Cancel
              </AppText>
            </Pressable>
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** The name field and button for a new collection. Description, renaming and sharing are on the web. */
function NewCollectionForm({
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

type NewCollectionSheetProps = {
  visible: boolean;
  /** Names already used in the project; JobLens refuses a second one. */
  existingNames: string[];
  onClose: () => void;
  onCreate: (name: string) => void;
};

/** New collection, from the collections list. */
export function NewCollectionSheet({
  visible,
  existingNames,
  onClose,
  onCreate,
}: NewCollectionSheetProps) {
  return (
    <Sheet visible={visible} title="New collection" onClose={onClose}>
      <NewCollectionForm existingNames={existingNames} onCreate={onCreate} />
    </Sheet>
  );
}

type AddToCollectionSheetProps = {
  visible: boolean;
  count: number;
  collections: MediaCollection[] | null | undefined;
  onClose: () => void;
  onPick: (collection: MediaCollection) => void;
  /** Make a collection and add the photos to it. */
  onCreate: (name: string) => void;
};

/**
 * Add to collection: the project's collections, and New collection at the top,
 * which turns the same sheet into the name field (one sheet, so two never stack).
 */
export function AddToCollectionSheet({
  visible,
  count,
  collections,
  onClose,
  onPick,
  onCreate,
}: AddToCollectionSheetProps) {
  const [naming, setNaming] = useState(false);
  const close = () => {
    setNaming(false);
    onClose();
  };
  const photos = `${count} ${count === 1 ? 'photo' : 'photos'}`;

  return (
    <Sheet
      visible={visible}
      title={naming ? `New collection for ${photos}` : `Add ${photos} to`}
      onClose={close}
    >
      {naming ? (
        <NewCollectionForm
          existingNames={(collections ?? []).map((collection) => collection.name)}
          onCreate={(name) => {
            setNaming(false);
            onCreate(name);
          }}
        />
      ) : (
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          <Row icon="add" label="New collection" onPress={() => setNaming(true)} />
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
      )}
    </Sheet>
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
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    gap: spacing.lg,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.gutter,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: colors.background,
    maxHeight: '80%',
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  cancel: { color: colors.secondary },
  list: { flexGrow: 0 },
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
