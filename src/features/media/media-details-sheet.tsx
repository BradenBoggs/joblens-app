import { useQuery } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon, type IconName } from '@/components/icon';
import { SheetContent } from '@/features/collections/collection-sheets';
import { ChipWrap, TagChip } from '@/features/tags/tag-chips';
import { colors, spacing } from '@/theme/tokens';

import { dateIsUploadDate, fileSummary, initials, longDateTime } from './media-facts';
import type { MediaItem } from './project-media';
import { useViewerMedia } from './use-viewer-media';

type DetailsProps = { projectId: string; mediaId: string; collectionId?: string };

/**
 * Swipe up in the viewer: who added it, when, how, its tags, where it was taken,
 * its collections, then the file. A row with nothing to say is left out.
 */
export function MediaDetailsSheet({ projectId, mediaId, collectionId }: DetailsProps) {
  const router = useRouter();
  const { item } = useViewerMedia(projectId, mediaId, collectionId);
  if (!item) return <SheetContent title="Details">{null}</SheetContent>;

  const camera =
    item.capture_source?.value === 'phone_camera' || item.capture_source?.value === 'web_camera';
  const noun = item.kind === 'video' ? 'video' : 'photo';
  const uploadDate = dateIsUploadDate(item);

  return (
    <SheetContent title="Details">
      <ScrollView style={styles.scroll} contentContainerStyle={styles.rows}>
        <View style={styles.who}>
          <View style={styles.avatar}>
            <AppText variant="label" style={styles.avatarText}>
              {initials(item.uploader_name)}
            </AppText>
          </View>
          <View style={styles.flex}>
            <AppText variant="label">{item.uploader_name ?? 'Former member'}</AppText>
            <AppText variant="caption" muted>
              {camera ? `Took this ${noun}` : `Added this ${noun}`}
            </AppText>
          </View>
        </View>

        {item.taken_at ? (
          <DetailRow icon="calendar" label={uploadDate ? 'Added' : 'Taken'}>
            <AppText>{longDateTime(item.taken_at)}</AppText>
          </DetailRow>
        ) : null}
        {item.capture_source ? (
          <DetailRow icon={camera ? 'camera' : 'upload'} label="Source">
            <AppText>{item.capture_source.label}</AppText>
          </DetailRow>
        ) : null}
        <DetailRow icon="tag" label="Tags">
          <ChipWrap>
            {(item.tags ?? []).map((tag) => (
              <TagChip key={tag.public_id} label={tag.name} />
            ))}
            <TagChip
              label="Tag"
              state="add"
              onPress={() =>
                router.replace({
                  pathname: '/projects/[projectId]/tags/apply',
                  params: { projectId, media: item.public_id },
                })
              }
            />
          </ChipWrap>
        </DetailRow>
        {item.location ? <LocationRow location={item.location} /> : null}
        {item.collections && item.collections.length > 0 ? (
          <DetailRow icon="folder" label="Collections">
            <Chips names={item.collections} />
          </DetailRow>
        ) : null}
        <DetailRow icon="file" label="File">
          <AppText>{item.filename}</AppText>
          <AppText variant="caption" muted>
            {fileSummary(item)}
          </AppText>
          {item.uploaded_at && !uploadDate ? (
            <AppText variant="caption" muted>
              Added {longDateTime(item.uploaded_at)}
            </AppText>
          ) : null}
        </DetailRow>
      </ScrollView>
    </SheetContent>
  );
}

/** The street address the phone finds for the position, with the position itself until then or when there is none. */
function LocationRow({ location }: { location: NonNullable<MediaItem['location']> }) {
  const { latitude, longitude } = location;
  const { data: address } = useQuery({
    queryKey: ['address', latitude, longitude],
    queryFn: async () => {
      const [place] = await Location.reverseGeocodeAsync({ latitude, longitude });

      return place ? formatAddress(place) : null;
    },
    staleTime: Infinity,
    retry: false,
  });
  const coordinates = `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`;
  const openInMaps = () =>
    void Linking.openURL(
      Platform.OS === 'ios'
        ? `https://maps.apple.com/?ll=${latitude},${longitude}&q=${latitude},${longitude}`
        : `geo:${latitude},${longitude}?q=${latitude},${longitude}`,
    );

  return (
    <DetailRow icon="map-pin" label="Location">
      <AppText>{address ?? coordinates}</AppText>
      <Pressable accessibilityRole="link" hitSlop={8} onPress={openInMaps}>
        <AppText variant="label" style={styles.link}>
          Open in Maps
        </AppText>
      </Pressable>
    </DetailRow>
  );
}

/** "412 Oak St, Dothan, AL". */
function formatAddress(place: Location.LocationGeocodedAddress): string | null {
  const street = [place.streetNumber, place.street].filter(Boolean).join(' ');
  const parts = [street || place.name, place.city, place.region].filter(Boolean);

  return parts.length > 0 ? parts.join(', ') : null;
}

function DetailRow({
  icon,
  label,
  children,
}: {
  icon: IconName;
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={20} color={colors.muted} />
      <View style={styles.rowText}>
        <AppText variant="caption" muted>
          {label}
        </AppText>
        {children}
      </View>
    </View>
  );
}

function Chips({ names }: { names: string[] }) {
  return (
    <View style={styles.chips}>
      {names.map((name) => (
        <View key={name} style={styles.chip}>
          <AppText variant="caption">{name}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 0, maxHeight: 560 },
  rows: { gap: spacing.lg, paddingBottom: spacing.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.secondary,
  },
  avatarText: { color: colors.onDark },
  row: { flexDirection: 'row', gap: spacing.md },
  rowText: { flex: 1, gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.xs },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  link: { color: colors.infoText },
});
