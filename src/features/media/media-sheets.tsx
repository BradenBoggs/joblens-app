import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { Icon, type IconName } from '@/components/icon';
import { useToast } from '@/components/toast';
import { SheetContent } from '@/features/collections/collection-sheets';
import { useConnection } from '@/features/connection/connection-provider';
import { toggleOriginal, useShowsOriginal } from '@/features/markup/show-original';
import { ApiError } from '@/lib/api';
import { colors, layout, spacing } from '@/theme/tokens';

import { PhotosAccessDenied, fileUrl, saveToPhotos, shareMedia } from './media-file';
import { useViewerMedia } from './use-viewer-media';

type SheetProps = { projectId: string; mediaId: string; collectionId?: string };

/** The viewer's ⋯ sheet: every action for one photo or video. Delete shows only when the user may delete it. */
export function MediaActionsSheet({ projectId, mediaId, collectionId }: SheetProps) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { item } = useViewerMedia(projectId, mediaId, collectionId);
  const params = { projectId, mediaId, ...(collectionId ? { collection: collectionId } : {}) };
  const noun = item?.kind === 'video' ? 'video' : 'photo';
  const showsOriginal = useShowsOriginal(mediaId);

  // Save and Share close the sheet first, then report back with a toast.
  const withFile = (work: () => Promise<void>, done?: string) => {
    router.back();
    if (offline) {
      toast({
        title: 'This needs a connection.',
        message: 'Try again when you have signal.',
        offline: true,
      });

      return;
    }
    work()
      .then(() => done && toast({ title: done }))
      .catch((error: unknown) =>
        toast(
          error instanceof PhotosAccessDenied
            ? {
                title: "JobLens can't add to Photos.",
                message: 'Allow it in Settings, then try again.',
              }
            : { title: `This ${noun} couldn't be loaded.`, message: 'Try again in a moment.' },
        ),
      );
  };

  // Each action replaces this sheet, so two sheets never stack.
  const actions: { icon: IconName; label: string; onPress: () => void; hidden?: boolean }[] = [
    {
      icon: 'pencil-line',
      label: 'Markup',
      hidden: item?.kind !== 'image' || item.can_annotate === false,
      onPress: () =>
        router.replace({ pathname: '/projects/[projectId]/media/[mediaId]/markup', params }),
    },
    {
      icon: 'eye',
      label: showsOriginal ? 'Show markup' : 'Show original',
      hidden: !item?.annotation_summary?.has_annotations || !item.original_preview_url,
      onPress: () => {
        router.back();
        toggleOriginal(mediaId);
      },
    },
    {
      icon: 'folder-plus',
      label: 'Add to collection',
      onPress: () =>
        router.replace({
          pathname: '/projects/[projectId]/collections/add',
          params: { projectId, media: mediaId },
        }),
    },
    {
      icon: 'download',
      label: 'Save to Photos',
      hidden: !item || !fileUrl(item),
      onPress: () => item && withFile(() => saveToPhotos(item), 'Saved to Photos.'),
    },
    {
      icon: 'share',
      label: 'Share',
      hidden: !item || !fileUrl(item),
      onPress: () => item && withFile(() => shareMedia(item)),
    },
    {
      icon: 'info',
      label: 'Details',
      onPress: () =>
        router.replace({ pathname: '/projects/[projectId]/media/[mediaId]/details', params }),
    },
  ];

  return (
    <SheetContent title={noun === 'video' ? 'Video' : 'Photo'}>
      <View style={styles.list}>
        {actions
          .filter((action) => !action.hidden)
          .map((action) => (
            <ActionRow key={action.label} {...action} />
          ))}
        {item?.can_delete ? (
          <>
            <View style={styles.divider} />
            <ActionRow
              icon="trash-2"
              label="Delete"
              danger
              onPress={() =>
                router.replace({ pathname: '/projects/[projectId]/media/[mediaId]/delete', params })
              }
            />
          </>
        ) : null}
      </View>
    </SheetContent>
  );
}

/** Asks once, then moves the photo to the project's Trash. Needs a connection. */
export function DeleteMediaSheet({ projectId, mediaId, collectionId }: SheetProps) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { item, moveToTrash } = useViewerMedia(projectId, mediaId, collectionId);
  const [deleting, setDeleting] = useState(false);
  const noun = item?.kind === 'video' ? 'video' : 'photo';
  const needsConnection = () =>
    toast({
      title: 'Delete needs a connection.',
      message: 'Try again when you have signal.',
      offline: true,
    });

  const remove = async () => {
    if (offline) {
      needsConnection();

      return;
    }
    setDeleting(true);
    try {
      await moveToTrash(mediaId);
      router.back();
      toast({ title: 'Moved to Trash.' });
    } catch (error) {
      setDeleting(false);
      if (error instanceof ApiError && error.isOffline) {
        needsConnection();
      } else {
        toast({
          title: `This ${noun} couldn't be deleted.`,
          message:
            error instanceof ApiError && error.status === 403
              ? 'Only the person who added it, an Admin or the owner can delete it.'
              : 'Try again in a moment.',
        });
      }
    }
  };

  return (
    <SheetContent title={`Delete this ${noun}?`}>
      <AppText muted>
        It moves to this project&apos;s Trash. It can be restored from Trash on the web.
      </AppText>
      <Button
        label={`Delete ${noun}`}
        variant="danger"
        busy={deleting}
        dimmed={offline}
        onPress={() => void remove()}
      />
    </SheetContent>
  );
}

function ActionRow({
  icon,
  label,
  onPress,
  danger = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  const color = danger ? colors.danger : colors.secondary;

  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} color={color} />
      <AppText variant="label" style={[styles.flex, danger && styles.danger]}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: layout.radius,
  },
  pressed: { backgroundColor: colors.surface },
  flex: { flex: 1 },
  danger: { color: colors.danger },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
