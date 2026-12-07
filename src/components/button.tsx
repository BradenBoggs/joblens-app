import { Icon, type IconName } from '@/components/icon';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing } from '@/theme/tokens';

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** `primary` is the page's one orange action, with white text; `secondary` is outlined; `danger` is the red Destructive button, for deleting. */
  variant?: 'primary' | 'secondary' | 'danger';
  icon?: IconName;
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
  const danger = variant === 'danger';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy }}
      accessibilityHint={accessibilityHint}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.primary : danger ? styles.danger : styles.secondary,
        pressed &&
          (primary
            ? styles.primaryPressed
            : danger
              ? styles.dangerPressed
              : styles.secondaryPressed),
        (disabled || dimmed) && styles.disabled,
      ]}
    >
      {busy ? (
        <ActivityIndicator
          color={primary ? colors.onBrand : danger ? colors.onDark : colors.text}
        />
      ) : (
        <>
          {icon ? (
            <Icon
              name={icon}
              size={18}
              color={primary ? colors.onBrand : danger ? colors.onDark : colors.secondary}
            />
          ) : null}
          <AppText
            variant="label"
            style={primary ? styles.primaryText : danger ? styles.dangerText : styles.secondaryText}
          >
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
  danger: { backgroundColor: colors.danger },
  dangerPressed: { opacity: 0.85 },
  disabled: { opacity: 0.5 },
  primaryText: { color: colors.onBrand },
  secondaryText: { color: colors.secondary },
  dangerText: { color: colors.onDark },
});
