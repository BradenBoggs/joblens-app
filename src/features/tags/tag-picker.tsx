import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, layout, spacing, typography } from '@/theme/tokens';

import { ChipWrap, TagChip } from './tag-chips';
import { mostUsed, sameTagName, searchTags, type Tag, type TagState } from './tags';

/** How many of the project's most-used tags show before "Show all". */
const MOST_USED = 12;

type TagPickerProps = {
  tags: Tag[] | null | undefined;
  stateOf: (tag: Tag) => TagState;
  /** What follows a tag's name; the project's photo count by default. */
  countOf?: (tag: Tag) => number | string | undefined;
  onToggle: (tag: Tag) => void;
  onCreate: (name: string) => void;
};

/**
 * The inside of a tag sheet: one box that searches every tag and creates a new
 * one, then the tags that are on, the project's most-used tags and "Show all".
 * Works the same with 10 tags or 100, and offline from the saved list.
 */
export function TagPicker({ tags, stateOf, countOf, onToggle, onCreate }: TagPickerProps) {
  const [search, setSearch] = useState('');
  const [showAll, setShowAll] = useState(false);
  const list = tags ?? [];
  const typed = search.trim();
  const exists = list.some((tag) => sameTagName(tag.name, typed));
  const count = countOf ?? ((tag: Tag) => (tag.waiting ? undefined : tag.media_count));

  const chip = (tag: Tag) => (
    <TagChip
      key={tag.public_id}
      label={tag.name}
      state={stateOf(tag)}
      count={count(tag)}
      onPress={() => onToggle(tag)}
    />
  );

  const create = () => {
    if (typed === '' || exists) return;
    onCreate(typed);
    setSearch('');
  };

  const on = list.filter((tag) => stateOf(tag) !== 'off');
  const rest = list.filter((tag) => stateOf(tag) === 'off');
  const shown = showAll ? rest : mostUsed(rest).slice(0, MOST_USED);

  return (
    <View style={styles.picker}>
      <View style={styles.search}>
        <Icon name="search" size={20} color={colors.muted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search or create a tag"
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Search or create a tag"
          autoCorrect={false}
          maxLength={100}
          returnKeyType="done"
          onSubmitEditing={create}
          style={styles.input}
        />
      </View>
      <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
        {typed !== '' ? (
          <ChipWrap>
            {!exists ? (
              <TagChip label={`Create “${typed}”`} state="create" onPress={create} />
            ) : null}
            {searchTags(list, typed).map(chip)}
          </ChipWrap>
        ) : (
          <>
            {on.length > 0 ? (
              <>
                <Section title="On now" />
                <ChipWrap>{on.map(chip)}</ChipWrap>
              </>
            ) : null}
            {rest.length > 0 ? (
              <>
                <Section title={showAll ? 'All tags' : 'Used in this project'} />
                <ChipWrap>{shown.map(chip)}</ChipWrap>
              </>
            ) : null}
            {!showAll && rest.length > MOST_USED ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setShowAll(true)}>
                <AppText variant="label" style={styles.showAll}>
                  Show all {list.length} tags
                </AppText>
              </Pressable>
            ) : null}
            {tags === null ? (
              <AppText variant="caption" muted style={styles.note}>
                Tags aren&apos;t saved on this phone yet. You can still create one, or open the
                project once with signal.
              </AppText>
            ) : tags !== undefined && list.length === 0 ? (
              <AppText variant="caption" muted style={styles.note}>
                No tags yet. Type a name to create the first one.
              </AppText>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Section({ title }: { title: string }) {
  return (
    <AppText variant="micro" muted accessibilityRole="header" style={styles.section}>
      {title.toUpperCase()}
    </AppText>
  );
}

const styles = StyleSheet.create({
  picker: { gap: spacing.md },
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
  list: { flexGrow: 0, maxHeight: 380 },
  section: {
    fontWeight: '700',
    letterSpacing: 0.5,
    marginTop: spacing.lg,
    marginBottom: 10,
  },
  showAll: { color: colors.infoText, marginTop: spacing.lg },
  note: { marginTop: spacing.lg },
});
