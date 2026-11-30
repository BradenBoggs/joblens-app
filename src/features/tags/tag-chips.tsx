import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, spacing } from '@/theme/tokens';

import type { TagState } from './tags';

const CHIP_HEIGHT = 36;
const FILTER_HEIGHT = 34;
/** The camera's own chips sit on the picture, so they are dark glass like its other controls. */
const cameraGlass = 'rgba(16, 24, 40, 0.6)';
const cameraLead = 'rgba(255, 255, 255, 0.16)';

type TagChipProps = {
  label: string;
  /** Default and On are a tag; Some is on some of the picked photos; Add and Create are actions. */
  state?: TagState | 'add' | 'create';
  /** A count after the name, such as 14 or "2 of 3". */
  count?: number | string;
  onPress?: () => void;
};

/**
 * Figma "Tag chip" (App size): tags are blue everywhere, as on the web. A tag that
 * is on is solid blue, one on only some of the photos is dashed, and Add or
 * Create are dashed actions.
 */
export function TagChip({ label, state = 'off', count, onPress }: TagChipProps) {
  const on = state === 'on';
  const action = state === 'add' || state === 'create';
  const textColor = on ? colors.onDark : state === 'add' ? colors.muted : colors.infoText;

  return (
    <Pressable
      accessibilityRole={action ? 'button' : 'checkbox'}
      accessibilityState={
        action ? undefined : { checked: on ? true : state === 'some' ? 'mixed' : false }
      }
      accessibilityLabel={count === undefined ? label : `${label}, ${count}`}
      disabled={!onPress}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        state === 'off' && styles.tag,
        on && styles.tagOn,
        state === 'some' && styles.tagSome,
        state === 'add' && styles.add,
        state === 'create' && styles.create,
        pressed && styles.pressed,
      ]}
    >
      {action ? <Icon name="plus" size={16} color={textColor} /> : null}
      <AppText variant="label" numberOfLines={1} style={{ color: textColor }}>
        {label}
      </AppText>
      {count !== undefined ? (
        <AppText variant="micro" style={[styles.count, { color: textColor }]}>
          {count}
        </AppText>
      ) : null}
    </Pressable>
  );
}

type FilterChipProps = {
  label: string;
  count?: number;
  icon?: IconName;
  selected?: boolean;
  onPress: () => void;
};

/** Figma "App/Filter chip": a white chip that turns plain dark when selected (never orange). */
export function FilterChip({ label, count, icon, selected = false, onPress }: FilterChipProps) {
  const textColor = selected ? colors.onDark : colors.text;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={count === undefined ? label : `${label}, ${count} photos`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.filter,
        selected && styles.filterOn,
        pressed && styles.pressed,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={textColor} /> : null}
      <AppText variant="label" numberOfLines={1} style={{ color: textColor }}>
        {label}
      </AppText>
      {count !== undefined ? (
        <AppText variant="micro" style={{ color: selected ? '#C9D3E1' : colors.muted }}>
          {count}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** Figma "App/Camera tag chip": Off is dark glass, On is white with a check, Tags opens the sheet. */
export function CameraTagChip({
  label,
  state,
  onPress,
}: {
  label: string;
  state: 'off' | 'on' | 'tags';
  onPress: () => void;
}) {
  const on = state === 'on';
  const textColor = on ? colors.text : colors.onDark;

  return (
    <Pressable
      accessibilityRole={state === 'tags' ? 'button' : 'checkbox'}
      accessibilityState={state === 'tags' ? undefined : { checked: on }}
      accessibilityLabel={state === 'tags' ? 'Tags for new photos' : `Tag ${label}`}
      onPress={onPress}
      style={[
        styles.chip,
        styles.camera,
        on && styles.cameraOn,
        state === 'tags' && styles.cameraLead,
      ]}
    >
      {state === 'tags' ? <Icon name="tag" size={16} color={textColor} /> : null}
      {on ? <Icon name="check" size={16} color={textColor} /> : null}
      <AppText variant="label" numberOfLines={1} style={{ color: textColor }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** A row of chips that scrolls sideways to the screen's edges and starts on the 20 pt edge. */
export function ChipRow({
  children,
  inset = spacing.gutter,
}: {
  children: React.ReactNode;
  inset?: number;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={{ marginHorizontal: -inset, flexGrow: 0 }}
      contentContainerStyle={[styles.row, { paddingHorizontal: inset }]}
    >
      {children}
    </ScrollView>
  );
}

/** Chips that wrap onto more lines, for sheets. */
export function ChipWrap({ children }: { children: React.ReactNode }) {
  return <View style={styles.wrap}>{children}</View>;
}

const styles = StyleSheet.create({
  chip: {
    height: CHIP_HEIGHT,
    borderRadius: CHIP_HEIGHT / 2,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  tag: { backgroundColor: colors.infoSoft },
  tagOn: { backgroundColor: colors.infoText },
  tagSome: {
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.infoText,
  },
  add: {
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#C3CBD6',
  },
  create: {
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.infoText,
  },
  count: { fontWeight: '500', opacity: 0.75 },
  pressed: { opacity: 0.7 },
  filter: {
    height: FILTER_HEIGHT,
    borderRadius: FILTER_HEIGHT / 2,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    flexShrink: 0,
  },
  filterOn: { backgroundColor: colors.secondary, borderColor: colors.secondary },
  camera: {
    backgroundColor: cameraGlass,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  cameraOn: { backgroundColor: colors.background, borderColor: colors.background },
  cameraLead: { backgroundColor: cameraLead, borderColor: 'transparent' },
  row: { gap: spacing.sm, alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
