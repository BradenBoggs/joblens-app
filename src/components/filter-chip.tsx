import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors } from '@/theme/tokens';

type FilterChipProps = {
  label: string;
  /** Shown after the label, such as how many are unread. Hidden at zero. */
  count?: number;
  selected: boolean;
  onPress: () => void;
};

/** Figma "App/Filter chip": a pill that narrows a list. The selected one is navy. */
export function FilterChip({ label, count = 0, selected, onPress }: FilterChipProps) {
  const text = count > 0 ? `${label} ${count > 99 ? '99+' : count}` : label;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected }}
      accessibilityLabel={count > 0 ? `${label}, ${count} unread` : label}
      hitSlop={7}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        selected ? styles.selected : styles.unselected,
        pressed && !selected && styles.pressed,
      ]}
    >
      <AppText variant="label" style={selected ? styles.selectedText : styles.text}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 34,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.secondary },
  unselected: { backgroundColor: colors.surface },
  pressed: { backgroundColor: colors.border },
  text: { color: colors.secondary },
  selectedText: { color: colors.onDark },
});
