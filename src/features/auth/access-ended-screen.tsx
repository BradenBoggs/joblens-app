import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { EmptyState } from '@/components/empty-state';
import { Notice } from '@/components/notice';
import { AppShell } from '@/components/shell/app-shell';
import { useToast } from '@/components/toast';
import { pendingCountQuery } from '@/features/uploads/captures';
import { spacing } from '@/theme/tokens';

import { useAuth } from './auth-provider';
import { confirmSignOut } from './confirm-sign-out';

/**
 * Shown instead of the app when the member can't use their workspace: removed from it,
 * or it has no team access right now. Like the web's "access unavailable" page, it says
 * why, keeps sign-out working, and lets the member back in by itself when access returns.
 * No prices or upgrade buttons (App Store rule).
 */
export function AccessEndedScreen() {
  const { accessEnded, member, signOut, checkAgain } = useAuth();
  const { data: waiting = 0 } = useQuery(pendingCountQuery);
  const [checking, setChecking] = useState(false);
  const toast = useToast();
  const company = member?.organization.name ?? 'your company';
  const paused = accessEnded === 'paused';
  const photos = waiting === 1 ? '1 photo is' : `${waiting} photos are`;

  const check = async () => {
    setChecking(true);
    const back = await checkAgain().finally(() => setChecking(false));
    if (!back) {
      toast({ title: 'Still no access.', message: 'You get back in by yourself once it returns.' });
    }
  };

  return (
    <AppShell>
      <View style={styles.content}>
        <EmptyState
          icon={paused ? 'users' : 'lock'}
          title={
            paused
              ? `Team access is paused for ${company}`
              : `You no longer have access to ${company}`
          }
          description={
            paused
              ? "Your company's plan doesn't include team members right now. Ask the owner. You'll get back in once it's on."
              : "You were removed from this company. If that's a mistake, ask your company admin."
          }
        />
        {waiting > 0 ? (
          <Notice icon="camera">
            <AppText variant="caption" style={styles.bold}>
              {photos} still on this phone.
            </AppText>{' '}
            They upload by themselves if your access comes back.
          </Notice>
        ) : null}
        <Button label="Check again" onPress={() => void check()} busy={checking} />
        <Button label="Sign out" variant="secondary" onPress={() => void confirmSignOut(signOut)} />
      </View>
    </AppShell>
  );
}

const styles = StyleSheet.create({
  content: { flex: 1, justifyContent: 'center', gap: spacing.md, paddingVertical: spacing.xl },
  bold: { fontWeight: '600' },
});
