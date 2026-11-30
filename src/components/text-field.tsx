import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing, typography } from '@/theme/tokens';

export type TextFieldProps = TextInputProps & {
  label: string;
  /** The message for this field, shown under it. */
  error?: string | null;
  optional?: boolean;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

/**
 * The app's one text input (Figma "App/Input"): a label, React Native's own
 * `TextInput`, and the field's error under it. Pass the keyboard and autofill
 * props for what is typed (`keyboardType`, `autoComplete`, `textContentType`)
 * so the phone offers the right keys and suggestions. In a form, use
 * `FormTextField`, which connects it to react-hook-form.
 */
export function TextField({
  label,
  error,
  optional = false,
  style,
  ref,
  ...props
}: TextFieldProps) {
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
        ref={ref}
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
