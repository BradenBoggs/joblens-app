import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { colors, layout, spacing } from '@/theme/tokens';

/**
 * A grey box with an icon and a short message, in the offline bar's surface color:
 * "You were signed out", "3 photos are still on this phone".
 */
export function Notice({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <View style={styles.notice} accessibilityRole="text">
      <Icon name={icon} size={18} color={colors.secondary} style={styles.icon} />
      <AppText variant="caption" style={styles.text}>
        {children}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: layout.radius,
    backgroundColor: colors.surface,
  },
  icon: { marginTop: 1 },
  text: { flex: 1 },
});
