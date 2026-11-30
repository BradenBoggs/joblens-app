import { Host, Picker } from '@expo/ui';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { SheetContent } from '@/features/collections/collection-sheets';
import type { TagFilter } from '@/features/media/project-media';
import { colors, layout, spacing, typography } from '@/theme/tokens';

import { mostUsed, searchTags, type Tag } from './tags';
import { useTags } from './use-tags';

/**
 * Every tag, for big projects: a tall sheet from Media with a search box, the
 * project's counts, most used first or A–Z. Tick as many as you like; Media
 * then shows the photos with all of them, or with any.
 */
export function AllTagsScreen({ projectId, filter }: { projectId: string; filter: TagFilter }) {
  const router = useRouter();
  const { tags } = useTags(projectId);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<'used' | 'name'>('used');
  const [selected, setSelected] = useState(filter.tagIds);
  const [match, setMatch] = useState(filter.match);

  const saved = (tags ?? []).filter((tag) => !tag.waiting);
  const sorted = order === 'used' ? mostUsed(saved) : saved;
  const rows = searchTags(sorted, search);

  const toggle = (tag: Tag) =>
    setSelected((current) =>
      current.includes(tag.public_id)
        ? current.filter((id) => id !== tag.public_id)
        : [...current, tag.public_id],
    );

  const single = selected.length === 1 ? saved.find((tag) => tag.public_id === selected[0]) : null;
  const show = () =>
    router.dismissTo({
      pathname: '/projects/[projectId]',
      params: { projectId, tags: selected.join(','), match },
    });

  return (
    <SheetContent title="All tags">
      <AppText variant="caption" muted>
        {saved.length} {saved.length === 1 ? 'tag' : 'tags'} in this workspace
      </AppText>
      <View style={styles.search}>
        <Icon name="search" size={20} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search tags"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Search tags"
          autoCorrect={false}
          style={styles.input}
        />
      </View>
      <View style={styles.listHead}>
        <AppText variant="micro" muted style={styles.section}>
          {order === 'used' ? 'MOST USED' : 'A–Z'}
        </AppText>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => setOrder(order === 'used' ? 'name' : 'used')}
        >
          <AppText variant="caption" style={styles.link}>
            {order === 'used' ? 'A–Z' : 'Most used'}
          </AppText>
        </Pressable>
      </View>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        {rows.map((tag) => {
          const checked = selected.includes(tag.public_id);

          return (
            <Pressable
              key={tag.public_id}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={`${tag.name}, ${tag.media_count} photos`}
              onPress={() => toggle(tag)}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={[styles.box, checked && styles.boxOn]}>
                {checked ? <Icon name="check" size={16} color={colors.onDark} /> : null}
              </View>
              <AppText variant={checked ? 'label' : 'body'} numberOfLines={1} style={styles.name}>
                {tag.name}
              </AppText>
              <AppText variant="caption" muted>
                {tag.media_count}
              </AppText>
            </Pressable>
          );
        })}
        {tags === null ? (
          <AppText variant="caption" muted style={styles.note}>
            Tags aren&apos;t saved on this phone yet. Open the project once with signal.
          </AppText>
        ) : tags !== undefined && rows.length === 0 ? (
          <AppText variant="caption" muted style={styles.note}>
            {search ? 'No tag has that name.' : 'No tags yet. Tag photos from the camera or Media.'}
          </AppText>
        ) : null}
      </ScrollView>
      <View style={styles.footer}>
        {selected.length > 1 ? (
          <Host matchContents>
            <Picker
              selectedValue={match}
              onValueChange={(value) => setMatch(value as TagFilter['match'])}
              accessibilityLabel="Photos with"
            >
              <Picker.Item label="Has all" value="all" />
              <Picker.Item label="Has any" value="any" />
            </Picker>
          </Host>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={
              selected.length === 0
                ? 'Show all photos'
                : single
                  ? `Show ${single.media_count} ${single.media_count === 1 ? 'photo' : 'photos'}`
                  : 'Show photos'
            }
            onPress={show}
          />
        </View>
      </View>
    </SheetContent>
  );
}

const styles = StyleSheet.create({
  search: {
    minHeight: layout.touchTarget,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  input: { flex: 1, color: colors.text, ...typography.body, paddingVertical: spacing.sm },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  section: { fontWeight: '700', letterSpacing: 0.5 },
  link: { color: colors.infoText, fontWeight: '600' },
  list: { flexGrow: 0, maxHeight: 440 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surface },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#C3CBD6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  name: { flex: 1 },
  note: { marginTop: spacing.lg },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
