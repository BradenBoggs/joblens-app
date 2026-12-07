import { useQuery } from '@tanstack/react-query';
import { FlashList } from '@shopify/flash-list';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';

import { AppText } from '@/components/app-text';
import { EmptyState } from '@/components/empty-state';
import { Icon } from '@/components/icon';
import { elapsedLabel } from '@/features/capture/record-button';
import { mediaCount } from '@/features/capture/media-count';
import { SmallGap, useListEdge } from '@/components/list-layout';
import { PendingChangesList } from '@/features/sync/pending-changes-list';
import { currentAccount } from '@/lib/access';
import { colors, layout, spacing } from '@/theme/tokens';

import { type Capture, capturesQuery, deleteCapture } from './captures';
import { isVideo, PROJECT_DELETED, retryCapture, runUploadQueue } from './upload-queue';

/** A photo someone else took on this phone: it waits for their sign-in and only they upload it. */
function isOtherAccount(capture: Capture): boolean {
  const account = currentAccount();

  return Boolean(account && capture.account_id && capture.account_id !== account);
}

const stateLabels: Record<Capture['state'], string> = {
  waiting: 'Waiting',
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
      `Discard this ${isVideo(capture) ? 'video' : 'photo'}?`,
      'It has not been uploaded and will be deleted from this phone.',
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => {
            for (const uri of [capture.file_uri, capture.poster_uri]) {
              const file = uri ? new File(uri) : null;
              if (file?.exists) {
                file.delete();
              }
            }
            void deleteCapture(capture.id);
          },
        },
      ],
    );

  const notDone = (captures ?? []).filter((capture) => capture.state !== 'done');
  const waiting = notDone.length;
  const videos = notDone.filter(isVideo).length;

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
              ? `${mediaCount({ photos: waiting - videos, videos })} waiting`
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
            title="Nothing waiting"
            description="Photos and videos you take show here until JobLens has them."
          />
        )
      }
      renderItem={({ item }) => (
        <View style={styles.row}>
          <Thumbnail capture={item} />
          <View style={styles.rowText}>
            <AppText variant="label">{item.project_name}</AppText>
            <AppText variant="caption" muted>
              {rowDetail(item)}
            </AppText>
            {isVideo(item) && item.state === 'uploading' && item.bytes_sent ? (
              <View style={styles.progress}>
                <View
                  style={[
                    styles.progressDone,
                    { width: `${Math.min(100, (item.bytes_sent / item.size) * 100)}%` },
                  ]}
                />
              </View>
            ) : null}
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

const MB = 1024 * 1024;

/** A photo's date and state; a video adds its length and size, and how much is sent while it uploads. */
function rowDetail(capture: Capture): string {
  if (!isVideo(capture)) {
    return `${new Date(capture.captured_at).toLocaleString()} · ${stateLabels[capture.state]}`;
  }

  const length = capture.duration_ms ? `${elapsedLabel(capture.duration_ms)} · ` : '';
  const total = Math.max(1, Math.round(capture.size / MB));
  const size =
    capture.state === 'uploading' && capture.bytes_sent
      ? `${Math.round(capture.bytes_sent / MB)} of ${total} MB`
      : `${total} MB · ${stateLabels[capture.state]}`;

  return `${length}${size}`;
}

/** The photo itself, or a video's still frame with the play mark, so rows can be told apart. */
function Thumbnail({ capture }: { capture: Capture }) {
  const video = isVideo(capture);
  const picture = video ? capture.poster_uri : capture.file_uri;

  return (
    <View style={styles.thumbnail}>
      {picture ? (
        <Image source={{ uri: picture }} recyclingKey={capture.id} style={styles.thumbnailImage} />
      ) : (
        <Icon name={video ? 'video' : 'image'} size={20} color={colors.placeholder} />
      )}
      {video ? (
        <View style={styles.play}>
          <Icon name="play" size={10} color={colors.onDark} filled />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  thumbnail: {
    width: 56,
    height: 56,
    borderRadius: layout.radius,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbnailImage: { width: '100%', height: '100%' },
  play: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(17, 24, 39, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progress: {
    height: 6,
    marginTop: spacing.xs,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  progressDone: { height: '100%', borderRadius: 3, backgroundColor: colors.text },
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
