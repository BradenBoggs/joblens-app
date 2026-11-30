import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { TopBarButton } from '@/components/shell/top-bar';
import { colors, shell, spacing } from '@/theme/tokens';

import { useViewerMedia } from './use-viewer-media';

/**
 * Markup from the viewer's ⋯ sheet. A placeholder until markup is redesigned for
 * the web and the phone together; photos are marked up on the web for now.
 */
export function MarkupPlaceholderScreen({
  projectId,
  mediaId,
  collectionId,
}: {
  projectId: string;
  mediaId: string;
  collectionId?: string;
}) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { item } = useViewerMedia(projectId, mediaId, collectionId);
  const source = item?.preview_url ?? item?.thumbnail_url;

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <View style={[styles.top, { paddingTop: insets.top }]}>
        <View style={styles.close}>
          <TopBarButton icon="x" label="Close markup" onPress={() => router.back()} />
        </View>
        <AppText variant="barTitle" style={styles.onDark}>
          Markup
        </AppText>
        <View style={styles.side} />
      </View>
      <View style={styles.photo}>
        {source ? (
          <Image source={{ uri: source }} contentFit="contain" style={styles.image} />
        ) : null}
      </View>
      <View style={[styles.panel, { paddingBottom: insets.bottom + spacing.xl }]}>
        <Icon name="pencil-line" size={28} color={colors.placeholder} />
        <AppText variant="heading" style={styles.onDark}>
          Markup is coming to the phone
        </AppText>
        <AppText style={styles.note}>
          Draw, add arrows and notes on photos here soon. For now, mark up photos in JobLens on the
          web.
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  top: {
    minHeight: shell.barHeight,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: shell.barPadding,
  },
  close: { borderRadius: shell.barButton / 2, backgroundColor: colors.background },
  side: { width: shell.barButton },
  photo: { flex: 1, opacity: 0.55 },
  image: { width: '100%', height: '100%' },
  panel: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.gutter,
    backgroundColor: colors.text,
  },
  onDark: { color: colors.onDark, textAlign: 'center' },
  note: { color: '#C9D3E1', textAlign: 'center' },
});
