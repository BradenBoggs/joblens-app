import { zodResolver } from '@hookform/resolvers/zod';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { FormTextField } from '@/components/form-text-field';
import { Notice } from '@/components/notice';
import { PageHeading } from '@/components/screen';
import { AppShell } from '@/components/shell/app-shell';
import { ApiError, isApiConfigured, webUrl } from '@/lib/api';
import { colors, shell, spacing } from '@/theme/tokens';

import { useAuth } from './auth-provider';
import { signInSchema, type SignInValues } from './sign-in-schema';

export function SignInScreen() {
  const { signIn, lastSignIn } = useAuth();
  const [needsCode, setNeedsCode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const forgotPasswordUrl = webUrl('/forgot-password');
  const {
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(useMemo(() => signInSchema(needsCode), [needsCode])),
    defaultValues: { email: lastSignIn?.email ?? '', password: '', code: '' },
    mode: 'onTouched',
  });

  const submit = handleSubmit(async ({ email, password, code }) => {
    try {
      await signIn({ email, password, code: needsCode ? code : undefined });
    } catch (signInError) {
      if (signInError instanceof ApiError && signInError.errors.code && !needsCode) {
        setNeedsCode(true);
        setError('root', { message: 'Enter the code from your authenticator app.' });
      } else if (signInError instanceof ApiError && signInError.isOffline) {
        setError('root', {
          message:
            'You need a connection to sign in the first time. After that, the app works offline.',
        });
      } else {
        setError('root', {
          message:
            signInError instanceof ApiError
              ? signInError.firstError()
              : signInError instanceof Error
                ? signInError.message
                : 'Sign-in failed.',
        });
      }
    }
  });

  return (
    <AppShell>
      <Image
        source={require('@/assets/brand/icon.png')}
        style={styles.mark}
        accessibilityIgnoresInvertColors
      />
      <PageHeading
        title="Sign in to JobLens"
        description="Use the email and password for your JobLens account."
      />
      {lastSignIn?.signedOutByServer ? (
        <Notice icon="circle-alert">
          <AppText variant="caption" style={styles.bold}>
            You were signed out.
          </AppText>{' '}
          This can happen after a password change or if your access changed. Photos that
          haven&apos;t uploaded stay on this phone and upload after you sign in.
        </Notice>
      ) : null}
      {!isApiConfigured() && (
        <AppText variant="caption" muted>
          This build has no server address. Set EXPO_PUBLIC_API_URL and rebuild.
        </AppText>
      )}
      <View style={styles.form}>
        <FormTextField
          control={control}
          name="email"
          label="Email"
          placeholder="you@company.com"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          keyboardType="email-address"
          textContentType="username"
        />
        <FormTextField
          control={control}
          name="password"
          label="Password"
          secureTextEntry={!showPassword}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="current-password"
          textContentType="password"
          returnKeyType={needsCode ? 'next' : 'go'}
          onSubmitEditing={needsCode ? undefined : () => void submit()}
        />
        <View style={styles.links}>
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => setShowPassword((shown) => !shown)}
          >
            <AppText variant="label" style={styles.link}>
              {showPassword ? 'Hide password' : 'Show password'}
            </AppText>
          </Pressable>
          {forgotPasswordUrl && (
            <Pressable
              accessibilityRole="link"
              hitSlop={12}
              onPress={() => void Linking.openURL(forgotPasswordUrl)}
            >
              <AppText variant="label" style={styles.link}>
                Forgot password?
              </AppText>
            </Pressable>
          )}
        </View>
        {needsCode && (
          <FormTextField
            control={control}
            name="code"
            label="Authentication code"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            autoFocus
          />
        )}
        {errors.root && (
          <AppText variant="label" style={styles.error} accessibilityLiveRegion="polite">
            {errors.root.message}
          </AppText>
        )}
        <Button label="Sign in" onPress={() => void submit()} busy={isSubmitting} />
      </View>
      <AppText variant="caption" muted style={styles.footer}>
        Works offline after your first sign-in.
      </AppText>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: shell.brandMark + spacing.lg,
    height: shell.brandMark + spacing.lg,
    borderRadius: 11,
    marginTop: spacing.xxl,
  },
  links: { flexDirection: 'row', justifyContent: 'space-between' },
  link: { color: colors.secondary },
  footer: { textAlign: 'center' },
  form: { gap: spacing.lg },
  error: { color: colors.danger },
  bold: { fontWeight: '600' },
});
