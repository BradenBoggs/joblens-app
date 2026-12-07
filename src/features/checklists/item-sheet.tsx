import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { TextField } from '@/components/text-field';
import { discardChange } from '@/features/sync/changes';
import { queryClient } from '@/lib/query-client';
import { colors, layout, spacing } from '@/theme/tokens';

import { answerItem } from './checklist-changes';
import { WaitingBadge } from './checklist-parts';
import { type Checklist, checklistsKey } from './project-checklists';
import { useChecklistItem } from './use-project-checklists';

const TILE = 76;

/**
 * One item, as a tall sheet over its checklist: the instructions, its photos, a note,
 * and the two answers. With Photo required on, Mark done stays off until it has a photo
 * (one taken here and still uploading counts: the answer waits for it).
 */
export function ItemSheet({
  projectId,
  checklistId,
  itemId,
}: {
  projectId: string;
  checklistId: string;
  itemId: string;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { checklist, item, index, waitingPhotos, refused } = useChecklistItem(
    projectId,
    checklistId,
    itemId,
  );
  const [note, setNote] = useState<string | null>(null);

  if (!checklist || !item) {
    return (
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
        <AppText variant="heading">This item isn&apos;t here any more</AppText>
        <Button label="Close" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  const shownNote = note ?? refused?.payload.response_note ?? item.response_note ?? '';
  const noteChanged = shownNote !== (item.response_note ?? '');
  const photos = item.photos.length + waitingPhotos.length;
  const canFinish = !item.photo_required || photos > 0;
  const noteField = noteChanged
    ? { response_note: shownNote.trim() === '' ? null : shownNote }
    : {};
  const answer = async (fields: Parameters<typeof answerItem>[3]) => {
    await answerItem(projectId, checklist, item, fields);
  };
  const close = () => router.back();
  const markDone = async () => {
    await answer({ state: 'completed', ...noteField });
    // Move on to the next open item, the way a crew works down the list.
    const next = checklist.items.slice(index + 1).find((candidate) => candidate.state === 'open');
    if (next) {
      router.replace({
        pathname: '/projects/[projectId]/checklists/[checklistId]/items/[itemId]',
        params: { projectId, checklistId, itemId: next.public_id },
      });
    } else close();
  };
  const removePhoto = (photoId: string) =>
    Alert.alert('Remove this photo from the item?', 'It stays in the project’s Media.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => void answer({ remove_photo_ids: [photoId] }),
      },
    ]);
  const params = { projectId, checklistId, itemId };

  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <AppText variant="micro" muted>
            Item {index + 1} of {checklist.items.length}
          </AppText>
          <AppText variant="heading" accessibilityRole="header">
            {item.title}
          </AppText>
        </View>

        {refused ? (
          <View style={styles.conflict}>
            <View style={styles.conflictHead}>
              <Icon name="clock" size={16} color={colors.brandText} />
              <AppText variant="label" style={styles.conflictText}>
                Updated by {item.addressed_by ?? 'someone else'}
                {item.updated_at
                  ? ` at ${new Date(item.updated_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                  : ''}
              </AppText>
            </View>
            {item.response_note ? <AppText variant="caption">{item.response_note}</AppText> : null}
          </View>
        ) : null}

        {item.instructions ? (
          <View style={styles.instructions}>
            <AppText variant="caption">{item.instructions}</AppText>
          </View>
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="label">Photos</AppText>
            {photos > 0 ? (
              <AppText variant="micro" muted>
                {photos} attached
              </AppText>
            ) : item.photo_required ? (
              <AppText variant="micro" style={styles.required}>
                Photo required
              </AppText>
            ) : null}
          </View>
          <View style={styles.tiles}>
            {item.photos.map((photo) => (
              <Pressable
                key={photo.public_id}
                accessibilityRole="button"
                accessibilityLabel="Photo"
                accessibilityHint="Press and hold to remove it from this item"
                onLongPress={() => removePhoto(photo.public_id)}
              >
                <Image source={photo.thumbnail_url} style={styles.tile} contentFit="cover" />
              </Pressable>
            ))}
            {waitingPhotos.map((capture) => (
              <View key={capture.id}>
                <Image source={capture.file_uri} style={styles.tile} contentFit="cover" />
                <View style={styles.tileBadge}>
                  <WaitingBadge small />
                </View>
              </View>
            ))}
            <AddTile
              icon="camera"
              label="Take photo"
              onPress={() =>
                router.push({
                  pathname: '/projects/[projectId]/camera',
                  params: { projectId, item: itemId, itemTitle: item.title },
                })
              }
            />
            <AddTile
              icon="image"
              label="From project"
              onPress={() =>
                router.push({
                  pathname: '/projects/[projectId]/checklists/[checklistId]/items/[itemId]/photos',
                  params,
                })
              }
            />
          </View>
        </View>

        <TextField
          label="Note"
          optional
          value={shownNote}
          onChangeText={setNote}
          placeholder="Add a note"
          multiline
          maxLength={2000}
          autoCapitalize="sentences"
          autoComplete="off"
          textContentType="none"
          style={styles.note}
        />
      </ScrollView>

      <View style={styles.footer}>
        {refused ? (
          <>
            <View style={styles.flex}>
              <Button
                label={
                  item.addressed_by ? `Keep ${item.addressed_by.split(' ')[0]}'s` : 'Keep theirs'
                }
                variant="secondary"
                onPress={() => {
                  setNote(null);
                  void discardChange(refused.id);
                }}
              />
            </View>
            <View style={styles.flex}>
              <Button
                label="Save my note"
                onPress={async () => {
                  const mine = refused.payload;
                  // Discarding downloads the checklist again, so the answer goes on JobLens's version.
                  await discardChange(refused.id);
                  const fresh =
                    queryClient
                      .getQueryData<Checklist[]>(checklistsKey(projectId))
                      ?.find((candidate) => candidate.public_id === checklistId)
                      ?.items.find((candidate) => candidate.public_id === itemId) ?? item;
                  await answerItem(projectId, checklist, fresh, {
                    state: mine.state,
                    response_note: shownNote.trim() === '' ? null : shownNote,
                    not_applicable_reason: mine.not_applicable_reason,
                  });
                  close();
                }}
              />
            </View>
          </>
        ) : item.state === 'open' ? (
          <>
            <View style={styles.flex}>
              <Button
                label="Not applicable"
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname:
                      '/projects/[projectId]/checklists/[checklistId]/items/[itemId]/not-applicable',
                    params,
                  })
                }
              />
            </View>
            <View style={styles.flex}>
              <Button
                label="Mark done"
                icon="check"
                disabled={!canFinish}
                accessibilityHint={canFinish ? undefined : 'Add a photo first'}
                onPress={() => void markDone()}
              />
            </View>
          </>
        ) : (
          <>
            <View style={styles.flex}>
              <Button
                label="Reopen"
                variant="secondary"
                onPress={() => void answer({ state: 'open' }).then(close)}
              />
            </View>
            <View style={styles.flex}>
              <Button
                label={noteChanged ? 'Save note' : 'Close'}
                onPress={() => (noteChanged ? void answer(noteField).then(close) : close())}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function AddTile({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.tile, styles.add, pressed && styles.pressed]}
    >
      <Icon name={icon} size={20} color={colors.text} />
      <AppText variant="micro" style={styles.addLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: colors.background },
  content: {
    gap: spacing.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  header: { gap: 2 },
  instructions: {
    padding: spacing.md,
    borderRadius: layout.radius,
    backgroundColor: colors.surface,
  },
  section: { gap: spacing.sm },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  required: { color: colors.infoText, fontWeight: '600' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tile: { width: TILE, height: TILE, borderRadius: layout.radius },
  tileBadge: { position: 'absolute', right: 4, bottom: 4 },
  add: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.placeholder,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  addLabel: { fontWeight: '600', textAlign: 'center' },
  pressed: { backgroundColor: colors.surface },
  note: { minHeight: 96, textAlignVertical: 'top' },
  conflict: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: layout.radius,
    backgroundColor: colors.brandSoft,
  },
  conflictHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  conflictText: { color: colors.brandText },
  footer: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  flex: { flex: 1 },
});
