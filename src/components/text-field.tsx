import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing, typography } from '@/theme/tokens';

type TextFieldProps = TextInputProps & {
  label: string;
  /** The server's message for this field, shown under it. */
  error?: string | null;
  optional?: boolean;
};

/** A labelled text input in the same style as the sign-in form. */
export function TextField({ label, error, optional = false, style, ...props }: TextFieldProps) {
  return (
    <View style={styles.field}>
      <AppText variant="label">
        {label}
        {optional ? (
          <AppText variant="caption" muted>
            {' '}
            (optional)
          </AppText>
        ) : null}
      </AppText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.placeholder}
        {...props}
        style={[
          styles.input,
          props.multiline && styles.multiline,
          error ? styles.inputError : null,
          style,
        ]}
      />
      {error ? (
        <AppText variant="caption" style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  input: {
    ...typography.body,
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
    color: colors.text,
    backgroundColor: colors.background,
  },
  multiline: { minHeight: 96, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
  error: { color: colors.danger },
});
