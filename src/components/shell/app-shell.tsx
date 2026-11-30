import type { PropsWithChildren, ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView, KeyboardToolbar } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConnectionBar } from '@/features/connection/connection-bar';
import { colors, layout, spacing } from '@/theme/tokens';

/**
 * The height of `KeyboardToolbar`. react-native-keyboard-controller defines it
 * (`KEYBOARD_TOOLBAR_HEIGHT` in its KeyboardToolbar constants) but does not
 * export it, so it is repeated here.
 */
const KEYBOARD_TOOLBAR_HEIGHT = 42;

type AppShellProps = PropsWithChildren<{
  /** Slot above the content. Leave empty for a page with no top bar. */
  topBar?: ReactNode;
  /** Slot below the content. Leave empty to hide the bottom bar on this page. */
  bottomBar?: ReactNode;
  /** Set to false when the content scrolls itself, such as a list. */
  scroll?: boolean;
}>;

/**
 * The frame every screen is built on: a top bar slot, the content, and a
 * bottom bar slot. Each page chooses what goes in the two bar slots, so the
 * bars can change or disappear from page to page. The bars own the safe areas
 * at their edge; the shell covers an edge whose slot is empty. The offline bar
 * sits under the top bar, so every page with one says when the phone is offline.
 * Pages that scroll keep the focused field above the keyboard, with the
 * keyboard's Previous, Next and Done bar over it, on every page, so no screen
 * handles the keyboard itself.
 */
export function AppShell({ topBar, bottomBar, scroll = true, children }: AppShellProps) {
  const insets = useSafeAreaInsets();
  const top = topBar ? 0 : insets.top;
  const bottom = bottomBar ? 0 : insets.bottom;

  return (
    <View style={styles.shell}>
      {topBar}
      {topBar ? <ConnectionBar /> : null}
      {scroll ? (
        <KeyboardAwareScrollView
          style={styles.body}
          // Room for the keyboard's toolbar and the usual space.
          bottomOffset={spacing.xl + KEYBOARD_TOOLBAR_HEIGHT}
          contentContainerStyle={[
            styles.content,
            {
              paddingTop: top + spacing.lg,
              paddingBottom: bottom + spacing.xxl,
              paddingLeft: Math.max(spacing.gutter, insets.left),
              paddingRight: Math.max(spacing.gutter, insets.right),
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </KeyboardAwareScrollView>
      ) : (
        <View
          style={[
            styles.body,
            {
              paddingTop: top,
              paddingBottom: bottom,
              paddingLeft: insets.left,
              paddingRight: insets.right,
            },
          ]}
        >
          {children}
        </View>
      )}
      {bottomBar}
      {scroll ? <KeyboardToolbar /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flex: 1, backgroundColor: colors.background },
  body: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: layout.contentWidth,
    alignSelf: 'center',
    gap: spacing.xl,
  },
});
