import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { File } from 'expo-file-system';
import { useRouter } from 'expo-router';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { SmallGap, useListEdge } from '@/components/list-layout';
import { PendingChangesList } from '@/features/sync/pending-changes-list';
import { currentAccount } from '@/lib/access';
import { colors, layout, spacing } from '@/theme/tokens';

import { type Capture, capturesQuery, deleteCapture } from './captures';
import { PROJECT_DELETED, retryCapture, runUploadQueue } from './upload-queue';

/** A photo someone else took on this phone: it waits for their sign-in and only they upload it. */
function isOtherAccount(capture: Capture): boolean {
  const account = currentAccount();

  return Boolean(account && capture.account_id && capture.account_id !== account);
}

const stateLabels: Record<Capture['state'], string> = {
  waiting: 'Waiting to upload',
  uploading: 'Uploading',
  checking: 'Checking on JobLens',
  done: 'Uploaded',
  rejected: 'Not uploaded',
};

export function UploadsScreen() {
  const router = useRouter();
  const { data: captures } = useQuery(capturesQuery);
  const edge = useListEdge();

  const discard = (capture: Capture) =>
    Alert.alert(
      'Discard this photo?',
      'It has not been uploaded and will be deleted from this phone.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            const file = new File(capture.file_uri);
            if (file.exists) {
              file.delete();
            }
            void deleteCapture(capture.id);
          },
        },
      ],
    );

  const waiting = (captures ?? []).filter((capture) => capture.state !== 'done').length;

  return (
    <FlashList
      data={captures ?? []}
      keyExtractor={(capture) => capture.id}
      style={styles.list}
      contentContainerStyle={[styles.content, { paddingHorizontal: edge }]}
      ItemSeparatorComponent={SmallGap}
      ListHeaderComponent={
        <View style={styles.header}>
          <AppText muted>
            {waiting > 0
              ? `${waiting} photos are saved on this phone and upload when you have service.`
              : 'Everything you took has been uploaded.'}
          </AppText>
          {waiting > 0 && (
            <Pressable
              accessibilityRole="button"
              onPress={() => void runUploadQueue()}
              style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
            >
              <AppText variant="label" style={styles.buttonText}>
                Try now
              </AppText>
            </Pressable>
          )}
          <PendingChangesList />
        </View>
      }
      ListEmptyComponent={
        captures === undefined ? undefined : (
          <EmptyState
            icon="cloud-check"
            title="No photos waiting"
            description="Photos you take in a project show here until JobLens has them."
          />
        )
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <View style={styles.rowText}>
            <AppText variant="label">{item.project_name}</AppText>
            <AppText variant="caption" muted>
              {new Date(item.captured_at).toLocaleString()} · {stateLabels[item.state]}
            </AppText>
            {isOtherAccount(item) ? (
              <AppText variant="caption" muted>
                From another account. It uploads when that account signs in on this phone.
              </AppText>
            ) : item.error && item.state !== 'done' ? (
              <AppText variant="caption" muted>
                {item.error}
              </AppText>
            ) : null}
          </View>
          {(item.state === 'rejected' || isOtherAccount(item)) && (
            <View style={styles.actions}>
              {isOtherAccount(item) ? null : item.error === PROJECT_DELETED ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    router.push({ pathname: '/move-photo', params: { captureId: item.id } })
                  }
                  style={styles.smallButton}
                >
                  <AppText variant="label">Move</AppText>
                </Pressable>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void retryCapture(item.id)}
                  style={styles.smallButton}
                >
                  <AppText variant="label">Retry</AppText>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                onPress={() => discard(item)}
                style={styles.smallButton}
              >
                <AppText variant="label">Discard</AppText>
              </Pressable>
            </View>
          )}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1, backgroundColor: colors.background },
  content: { paddingTop: spacing.lg, paddingBottom: spacing.xxl },
  header: { gap: spacing.md, marginBottom: spacing.md },
  button: {
    minHeight: layout.touchTarget,
    borderRadius: layout.radius,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { backgroundColor: colors.brandPressed },
  buttonText: { color: colors.onBrand },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
  },
  rowText: { flex: 1, gap: 2 },
  actions: { gap: spacing.xs },
  smallButton: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: layout.radius,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
