import { Icon } from '@/components/icon';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing } from '@/theme/tokens';

import { pendingCountQuery } from './captures';

type UploadNoticeProps = {
  /** Show the row even when nothing is waiting, as on Account. */
  showWhenEmpty?: boolean;
};

/**
 * One row that says how many photos are still on this phone and opens the list
 * of them. Uploading is a status, not a place, so it has no tab of its own.
 */
export function UploadNotice({ showWhenEmpty = false }: UploadNoticeProps) {
  const router = useRouter();
  const { data: waiting = 0 } = useQuery(pendingCountQuery);

  if (waiting === 0 && !showWhenEmpty) return null;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push('/uploads')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Icon
        name={waiting > 0 ? 'cloud-upload' : 'cloud-check'}
        size={22}
        color={colors.secondary}
      />
      <View style={styles.text}>
        <AppText variant="label">
          {waiting > 0
            ? `${waiting} ${waiting === 1 ? 'photo' : 'photos'} waiting to upload`
            : 'All photos uploaded'}
        </AppText>
        {waiting > 0 && (
          <AppText variant="caption" muted>
            They upload by themselves when you have service.
          </AppText>
        )}
      </View>
      <Icon name="chevron-right" size={18} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
  },
  pressed: { backgroundColor: colors.surface },
  text: { flex: 1, gap: 2 },
});
