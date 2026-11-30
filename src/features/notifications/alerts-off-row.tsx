import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, layout, spacing } from '@/theme/tokens';

import { turnOnAlerts, useAlertsPermission } from './push-alerts';

/** On Account while alerts are off: tapping asks again, or opens the phone's settings. */
export function AlertsOffRow() {
  const permission = useAlertsPermission();
  if (permission === undefined || permission === 'on') return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Turns on alerts for this phone"
      onPress={() => void turnOnAlerts()}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Icon name="bell-off" size={22} color={colors.secondary} />
      <View style={styles.text}>
        <AppText variant="label">Alerts on this phone are off</AppText>
        <AppText variant="caption" muted>
          Turn on to hear about mentions, replies and new photos.
        </AppText>
      </View>
      <Icon name="chevron-right" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 64,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
  },
  pressed: { backgroundColor: colors.surface },
  text: { flex: 1, gap: 2 },
});
