import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { colors, spacing } from '@/theme/tokens';

import { turnOnAlerts } from './push-alerts';

/**
 * Shown once after sign in, before the phone's own prompt, so the member knows
 * what JobLens will alert them about. "Not now" leaves the Account row to turn them on later.
 */
export function TurnOnAlertsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  const turnOn = async () => {
    setBusy(true);
    try {
      await turnOnAlerts();
    } catch {
      // No signal: the push address registers on the next launch.
    } finally {
      setBusy(false);
      router.back();
    }
  };

  return (
    <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.lg }]}>
      <View style={styles.copy}>
        <AppText variant="heading" accessibilityRole="header">
          Get alerts on this phone?
        </AppText>
        <AppText muted>
          We&apos;ll let you know when someone mentions you, replies to you, or adds photos to your
          projects.
        </AppText>
      </View>
      <View style={styles.actions}>
        <View style={styles.action}>
          <Button label="Turn on alerts" onPress={() => void turnOn()} busy={busy} />
        </View>
        <View style={styles.action}>
          <Button
            label="Not now"
            variant="secondary"
            onPress={() => router.back()}
            disabled={busy}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    gap: spacing.xl,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.gutter,
    backgroundColor: colors.background,
  },
  copy: { gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.md },
  action: { flex: 1 },
});
