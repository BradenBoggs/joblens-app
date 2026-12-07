import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { PageHeading } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-provider';
import { confirmSignOut } from '@/features/auth/confirm-sign-out';
import { AlertsOffRow } from '@/features/notifications/alerts-off-row';
import { UploadNotice } from '@/features/uploads/upload-notice';
import { colors, layout, spacing } from '@/theme/tokens';

export function AccountScreen() {
  const { member, signOut } = useAuth();
  const router = useRouter();

  return (
    <>
      <PageHeading title="Account" />
      <AlertsOffRow />
      <View style={styles.details}>
        <AppText variant="label">{member?.user.name ?? 'Signed in'}</AppText>
        {member && (
          <>
            <AppText variant="caption" muted>
              {member.user.email}
            </AppText>
            <AppText variant="caption" muted>
              {member.organization.name}
            </AppText>
          </>
        )}
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/checklist-templates')}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Icon name="layers" size={22} color={colors.secondary} />
        <AppText variant="label" style={styles.flex}>
          Checklist templates
        </AppText>
        <Icon name="chevron-right" size={18} color={colors.muted} />
      </Pressable>
      <UploadNotice showWhenEmpty />
      <Pressable
        accessibilityRole="button"
        onPress={() => void confirmSignOut(signOut)}
        style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}
      >
        <AppText variant="label">Sign out</AppText>
      </Pressable>
      <AppText variant="caption" muted>
        JobLens app version {Constants.expoConfig?.version ?? 'development'}
      </AppText>
    </>
  );
}

const styles = StyleSheet.create({
  details: {
    gap: spacing.xs,
    padding: spacing.lg,
    borderRadius: layout.radius,
    backgroundColor: colors.surface,
  },
  signOut: {
    minHeight: layout.touchTarget,
    borderRadius: layout.radius,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { backgroundColor: colors.surface },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget + 8,
    paddingHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
  },
  flex: { flex: 1 },
});
