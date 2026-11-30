import { useWindowDimensions, View } from 'react-native';

import { layout, spacing } from '@/theme/tokens';

/**
 * The space at each side of a list: the 20 pt page edge, wider on a tablet so
 * the list stays as wide as other pages. FlashList takes it as horizontal
 * padding, because its rows ignore `maxWidth` and `gap` on the content.
 */
export function listEdge(windowWidth: number): number {
  return Math.max(spacing.gutter, (windowWidth - layout.contentWidth) / 2 + spacing.gutter);
}

/** `listEdge` for the current window, updated when the phone rotates. */
export function useListEdge(): number {
  return listEdge(useWindowDimensions().width);
}

/** Space between list rows, for FlashList's `ItemSeparatorComponent`. */
export function SmallGap() {
  return <View style={{ height: spacing.sm }} />;
}

export function MediumGap() {
  return <View style={{ height: spacing.md }} />;
}
