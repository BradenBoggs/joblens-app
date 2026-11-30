import Constants from 'expo-constants';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { PageHeading } from '@/components/screen';
import { useAuth } from '@/features/auth/auth-provider';
import { confirmSignOut } from '@/features/auth/confirm-sign-out';
import { AlertsOffRow } from '@/features/notifications/alerts-off-row';
import { UploadNotice } from '@/features/uploads/upload-notice';
import { colors, layout, spacing } from '@/theme/tokens';

export function AccountScreen() {
  const { member, signOut } = useAuth();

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
});
