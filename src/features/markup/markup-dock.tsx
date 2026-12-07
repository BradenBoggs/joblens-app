import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, spacing } from '@/theme/tokens';

import { type MarkupTool, markupColors, markupWeights } from './annotations';

/** The editor's own dark surfaces; it is dark like the viewer in every theme. */
export const editorColors = {
  dock: '#0B0F17',
  selectedWeight: '#2A3345',
  toolText: '#C9D3E1',
  off: '#5B6475',
} as const;

const tools: { tool: MarkupTool; icon: IconName; label: string }[] = [
  { tool: 'arrow', icon: 'move-up-right', label: 'Arrow' },
  { tool: 'pen', icon: 'pen', label: 'Draw' },
  { tool: 'rectangle', icon: 'square', label: 'Box' },
  { tool: 'circle', icon: 'circle', label: 'Circle' },
  { tool: 'text', icon: 'type', label: 'Text' },
];

/**
 * Colors, line weights and tools, always in view at the bottom. With a mark selected,
 * a color or weight changes that mark.
 */
export function MarkupDock({
  tool,
  color,
  strokeWidth,
  bottomInset,
  onTool,
  onColor,
  onWeight,
}: {
  tool: MarkupTool;
  color: string;
  strokeWidth: number;
  bottomInset: number;
  onTool: (tool: MarkupTool) => void;
  onColor: (color: string) => void;
  onWeight: (strokeWidth: number) => void;
}) {
  return (
    <View style={[styles.dock, { paddingBottom: bottomInset + spacing.sm }]}>
      <View style={styles.inks}>
        {markupColors.map((ink) => (
          <Ink key={ink.value} ink={ink} selected={ink.value === color} onPress={onColor} />
        ))}
        <View style={styles.separator} />
        {markupWeights.map((weight, index) => (
          <Pressable
            key={weight.value}
            accessibilityRole="button"
            accessibilityLabel={`${weight.name} line`}
            accessibilityState={{ selected: weight.value === strokeWidth }}
            onPress={() => onWeight(weight.value)}
            style={[styles.weight, weight.value === strokeWidth && styles.weightSelected]}
          >
            <View style={[styles.weightLine, { height: [2, 4, 7][index] }]} />
          </Pressable>
        ))}
      </View>
      <View style={styles.tools}>
        {tools.map((item) => {
          const selected = item.tool === tool;

          return (
            <Pressable
              key={item.tool}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onTool(item.tool)}
              style={[styles.tool, selected && styles.toolSelected]}
            >
              <Icon
                name={item.icon}
                size={22}
                color={selected ? colors.text : editorColors.toolText}
              />
              <AppText
                variant="micro"
                style={[styles.toolLabel, selected && styles.toolLabelSelected]}
              >
                {item.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** One ink. Its name is read out, since the dot alone is only a color. */
export function Ink({
  ink,
  selected,
  size = 26,
  onPress,
}: {
  ink: { name: string; value: string };
  selected: boolean;
  size?: number;
  onPress: (color: string) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={ink.name}
      accessibilityState={{ selected }}
      hitSlop={6}
      onPress={() => onPress(ink.value)}
      style={[
        styles.ink,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: ink.value },
        selected && styles.inkSelected,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dock: {
    backgroundColor: editorColors.dock,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
  },
  inks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.md,
  },
  ink: { borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.25)' },
  inkSelected: { borderColor: colors.onDark, transform: [{ scale: 1.1 }] },
  separator: { width: 1, height: 22, backgroundColor: 'rgba(255, 255, 255, 0.2)' },
  weight: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weightSelected: { backgroundColor: editorColors.selectedWeight },
  weightLine: { width: 16, borderRadius: 4, backgroundColor: colors.onDark },
  tools: { flexDirection: 'row', justifyContent: 'space-between' },
  tool: {
    width: 64,
    height: 58,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  toolSelected: { backgroundColor: colors.background },
  toolLabel: { color: editorColors.toolText },
  toolLabelSelected: { color: colors.text, fontWeight: '600' },
});
