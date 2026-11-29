import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing } from '@/theme/tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** `primary` is the page's one orange action; `secondary` is outlined. */
  variant?: 'primary' | 'secondary';
  icon?: ComponentProps<typeof Ionicons>['name'];
  disabled?: boolean;
  busy?: boolean;
  /** Keeps the button tappable but greyed out, for actions that need a connection. */
  dimmed?: boolean;
  accessibilityHint?: string;
};

/** A full-width text button, at least 48 points tall. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  disabled = false,
  busy = false,
  dimmed = false,
  accessibilityHint,
}: ButtonProps) {
  const primary = variant === 'primary';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      accessibilityHint={accessibilityHint}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : styles.secondary,
        pressed && (primary ? styles.primaryPressed : styles.secondaryPressed),
        (disabled || dimmed) && styles.disabled,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={colors.text} />
      ) : (
        <>
          {icon ? (
            <Ionicons name={icon} size={18} color={primary ? colors.text : colors.secondary} />
          ) : null}
          <AppText variant="label" style={primary ? styles.primaryText : styles.secondaryText}>
            {label}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: layout.touchTarget,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: layout.radius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: { backgroundColor: colors.brand },
  primaryPressed: { backgroundColor: colors.brandPressed },
  secondary: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background },
  secondaryPressed: { backgroundColor: colors.surface },
  disabled: { opacity: 0.5 },
  primaryText: { color: colors.text },
  secondaryText: { color: colors.secondary },
});
