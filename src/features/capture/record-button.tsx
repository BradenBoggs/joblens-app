import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, shell, spacing } from '@/theme/tokens';

/** The red every phone camera uses for recording; the one place the app uses it. */
const RECORD_RED = '#E5342B';

/** The video shutter: a red circle to start, a red square to stop. Same size as the photo button. */
export function RecordButton({ recording, onPress }: { recording: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={recording ? 'Stop recording' : 'Record video'}
      onPress={onPress}
      style={styles.ring}
    >
      <View style={recording ? styles.stop : styles.record} />
    </Pressable>
  );
}

/** How long the video has been recording, as m:ss in a red pill. */
export function RecordingTimer({ since }: { since: Date }) {
  const [now, setNow] = useState(() => since.getTime());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);

    return () => clearInterval(timer);
  }, []);

  return (
    <View style={styles.timer} accessibilityLiveRegion="polite">
      <View style={styles.dot} />
      <AppText variant="label" style={styles.timerText}>
        {elapsedLabel(now - since.getTime())}
      </AppText>
    </View>
  );
}

/** 42 s -> "0:42", 75 min -> "1:15:00". */
export function elapsedLabel(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');

  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
}

const styles = StyleSheet.create({
  ring: {
    width: shell.actionButton + 8,
    height: shell.actionButton + 8,
    borderRadius: (shell.actionButton + 8) / 2,
    borderWidth: 4,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  record: {
    width: shell.actionButton - 8,
    height: shell.actionButton - 8,
    borderRadius: (shell.actionButton - 8) / 2,
    backgroundColor: RECORD_RED,
  },
  stop: { width: 26, height: 26, borderRadius: 6, backgroundColor: RECORD_RED },
  timer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: layout.radius,
    backgroundColor: RECORD_RED,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.background },
  timerText: { color: colors.background, fontVariant: ['tabular-nums'] },
});
