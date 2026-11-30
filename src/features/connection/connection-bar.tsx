import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { type ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, spacing } from '@/theme/tokens';

import { type ConnectionPhase, useConnection } from './connection-provider';

type Look = {
  icon: ComponentProps<typeof Ionicons>['name'];
  lead: string;
  rest: string;
  synced?: boolean;
};

/**
 * The App/Connection bar: one slim bar under the top bar on every page that says
 * the phone is offline, then that it is syncing, then that everything synced.
 * Tapping it opens Photo uploads, where everything still on the phone is listed.
 */
export function ConnectionBar() {
  const router = useRouter();
  const connection = useConnection();
  const look = lookFor(connection.phase, connection);

  if (!look) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint="Opens Photo uploads"
      accessibilityLiveRegion="polite"
      onPress={() => router.push('/uploads')}
      style={[styles.bar, look.synced && styles.synced]}
    >
      <Ionicons
        name={look.icon}
        size={18}
        color={look.synced ? colors.successText : colors.secondary}
        style={styles.icon}
      />
      <View style={styles.text}>
        <AppText variant="caption" style={look.synced ? styles.syncedText : styles.lead}>
          {look.lead}
          {look.rest ? <AppText variant="caption" muted>{` ${look.rest}`}</AppText> : null}
        </AppText>
      </View>
    </Pressable>
  );
}

function lookFor(
  phase: ConnectionPhase,
  { waitingPhotos, waitingChanges, nothingWaited }: ReturnType<typeof useConnection>,
): Look | null {
  const waiting = waitingPhotos + waitingChanges;

  switch (phase) {
    case 'offline':
      return {
        icon: 'cloud-offline-outline',
        lead: "You're offline.",
        rest: `Changes save to this phone and sync later.${waiting > 0 ? ` ${waiting} waiting.` : ''}`,
      };
    case 'syncing':
      return {
        icon: 'sync-outline',
        lead: 'Back online.',
        rest: `Syncing ${syncingLabel(waitingPhotos, waitingChanges)}…`,
      };
    case 'synced':
      return {
        icon: 'checkmark-circle-outline',
        lead: nothingWaited ? 'Back online.' : 'All synced.',
        rest: '',
        synced: true,
      };
    case 'failed':
      return {
        icon: 'alert-circle-outline',
        lead: "Something didn't sync.",
        rest: 'Tap to see what.',
      };
    default:
      return null;
  }
}

function syncingLabel(photos: number, changes: number): string {
  const parts = [
    photos > 0 ? `${photos} ${photos === 1 ? 'photo' : 'photos'}` : null,
    changes > 0 ? `${changes} ${changes === 1 ? 'change' : 'changes'}` : null,
  ].filter(Boolean);

  return parts.join(' and ');
}

/**
 * The App/Camera status pill: where the bars are hidden (camera, photo viewer),
 * a small dark pill at the top says the phone is offline, away from the shutter.
 */
export function CameraStatusPill() {
  const { offline } = useConnection();

  if (!offline) return null;

  return (
    <View style={styles.pill} accessibilityLiveRegion="polite">
      <Ionicons name="cloud-offline-outline" size={14} color={colors.onDark} />
      <AppText variant="micro" style={styles.pillText}>
        Offline · saving to phone
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    paddingHorizontal: spacing.gutter,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  synced: { backgroundColor: colors.successSoft, borderBottomColor: colors.successSoft },
  icon: { marginTop: 1 },
  text: { flex: 1 },
  lead: { color: colors.text, fontWeight: '600' },
  syncedText: { color: colors.successText, fontWeight: '600' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: 'rgba(17, 24, 39, 0.75)',
  },
  pillText: { color: colors.onDark, fontWeight: '600' },
});
