import { Host, Switch } from '@expo/ui';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { SheetContent } from '@/features/collections/collection-sheets';
import { ActionRow } from '@/features/media/media-sheets';
import { spacing } from '@/theme/tokens';

import { type DraftItem, moveItem, useBuilder } from './builder-state';

/**
 * Edit one item in the builder: title, instructions, Photo required, its place in the
 * list, or delete it. Changes apply to the draft at once; the builder's Save sends them.
 */
export function EditItemSheet({ itemKey }: { itemKey: string }) {
  const router = useRouter();
  const { draft, setDraft } = useBuilder();
  const items = draft?.items ?? [];
  const index = items.findIndex((item) => item.key === itemKey);
  const item = items[index];
  if (!item) return null;

  const update = (fields: Partial<DraftItem>) =>
    setDraft((current) => ({
      ...current,
      items: current.items.map((candidate) =>
        candidate.key === itemKey ? { ...candidate, ...fields } : candidate,
      ),
    }));
  const move = (by: -1 | 1) =>
    setDraft((current) => ({ ...current, items: moveItem(current.items, itemKey, by) }));
  const remove = () => {
    setDraft((current) => ({
      ...current,
      items: current.items.filter((candidate) => candidate.key !== itemKey),
    }));
    router.back();
  };

  return (
    <SheetContent title={`Item ${index + 1} of ${items.length}`}>
      <TextField
        label="Title"
        value={item.title}
        onChangeText={(title) => update({ title })}
        maxLength={200}
        autoCapitalize="sentences"
        autoComplete="off"
        textContentType="none"
      />
      <TextField
        label="Instructions"
        optional
        value={item.instructions ?? ''}
        onChangeText={(instructions) => update({ instructions })}
        maxLength={2000}
        multiline
        autoCapitalize="sentences"
        autoComplete="off"
        textContentType="none"
        style={styles.instructions}
      />
      <View style={styles.switchRow}>
        <AppText variant="label">Photo required</AppText>
        <Host matchContents>
          <Switch
            value={item.photo_required}
            onValueChange={(photo_required) => update({ photo_required })}
          />
        </Host>
      </View>
      <View>
        {index > 0 ? <ActionRow icon="arrow-up" label="Move up" onPress={() => move(-1)} /> : null}
        {index < items.length - 1 ? (
          <ActionRow icon="arrow-down" label="Move down" onPress={() => move(1)} />
        ) : null}
        <ActionRow icon="trash-2" label="Delete item" danger onPress={remove} />
      </View>
      <Button label="Done" onPress={() => router.back()} />
    </SheetContent>
  );
}

const styles = StyleSheet.create({
  instructions: { minHeight: 80, textAlignVertical: 'top' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
});
