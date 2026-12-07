import { Icon } from '@/components/icon';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { Paths } from 'expo-file-system';
import * as Linking from 'expo-linking';
import * as Location from 'expo-location';
import {
  router as appRouter,
  useFocusEffect,
  useIsFocused,
  useLocalSearchParams,
  useRouter,
} from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  type CameraRef,
  type FlashMode,
  useCameraDevice,
  useCameraPermission,
  usePhotoOutput,
} from 'react-native-vision-camera';

import { AppText } from '@/components/app-text';
import { useToast } from '@/components/toast';
import { ActionButton } from '@/components/shell/bottom-bar';
import { CameraStatusPill } from '@/features/connection/connection-bar';
import { CameraTagChip, ChipRow } from '@/features/tags/tag-chips';
import { mostUsed } from '@/features/tags/tags';
import { useTags } from '@/features/tags/use-tags';
import { capturesQuery, pendingCountsByProjectQuery } from '@/features/uploads/captures';
import { colors, layout, spacing } from '@/theme/tokens';

import { type CaptureProject, LOW_STORAGE_BYTES, saveCapture } from './save-capture';
import { useAddFromLibrary } from './use-add-from-library';
import { activeLevel, type ZoomLevel, zoomLabel, zoomLevels } from './zoom-levels';

const flashModes: FlashMode[] = ['off', 'auto', 'on'];
const flashIcons = { off: 'zap-off', auto: 'zap', on: 'zap' } as const;
const flashLabels = { off: 'Flash off', auto: 'Flash automatic', on: 'Flash on' } as const;

/** How many of the latest photos show in the pile. */
const PILE_SIZE = 3;
/** How fast a tap on a zoom button zooms. */
const ZOOM_RATE = 4;
/** How often the zoom buttons catch up with a pinch. */
const ZOOM_READ_MS = 200;
/** The tag row sits this far above the bottom of the screen, clear of the bottom bar. */
const TAGS_ABOVE_BAR = 128;
/** How many of the project's most-used tags the camera row offers after the ones that are on. */
const CAMERA_TAGS = 12;
const PILE_PHOTO = 52;
/** The newest photo sits straight on top; the ones under it fan out. */
const pileTilt = [
  {},
  { transform: [{ rotate: '7deg' }, { translateX: 4 }] },
  { transform: [{ rotate: '-10deg' }, { translateX: -5 }] },
];

/**
 * Whether the phone is nearly full. It sits under the captures key, so it is
 * checked again whenever a photo is saved, uploaded or removed.
 */
const lowStorageQuery = queryOptions({
  queryKey: [...capturesQuery.queryKey, 'low-storage'] as const,
  queryFn: () => Paths.availableDiskSpace < LOW_STORAGE_BYTES,
  networkMode: 'always',
  staleTime: Infinity,
  meta: { persist: false },
});

/** Full-screen photo capture for one project. Capture never waits for the network. */
export function CameraScreen({ project }: { project: CaptureProject }) {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  // The tags that are on live in the address, so the tag sheet can hand back a choice
  // and closing the camera turns them all off.
  // Opened from a checklist item: every photo is attached to that item once JobLens has it.
  const params = useLocalSearchParams<{ tags?: string; item?: string; itemTitle?: string }>();
  const checklistItemId = params.item ?? null;
  const onIds = useMemo(
    () => (params.tags ? params.tags.split(',').filter(Boolean) : []),
    [params.tags],
  );
  const { tags } = useTags(project.public_id);
  const [tagSheetOpen, setTagSheetOpen] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const photoOutput = usePhotoOutput({
    containerFormat: 'jpeg',
    qualityPrioritization: 'balanced',
  });
  const [flash, setFlash] = useState<FlashMode>('off');
  // All of the phone's back lenses as one camera, so zoom moves between them like the phone's own camera.
  const device = useCameraDevice('back', {
    physicalDevices: ['ultra-wide-angle', 'wide-angle', 'telephoto'],
  });
  const camera = useRef<CameraRef>(null);
  const [levels, setLevels] = useState<ZoomLevel[]>([]);
  const [displayZoom, setDisplayZoom] = useState(1);
  const [takenHere, setTakenHere] = useState(0);
  const [pile, setPile] = useState<string[]>([]);
  const { data: pendingCounts } = useQuery(pendingCountsByProjectQuery);
  const waiting = pendingCounts?.[project.public_id] ?? 0;
  const [error, setError] = useState<string | null>(null);
  const { data: lowStorage = false } = useQuery(lowStorageQuery);
  const inFlight = useRef(0);
  /** The photos taken since the camera opened, so Change on the closing toast can retag them. */
  const [takenIds, setTakenIds] = useState<string[]>([]);
  const { addFromLibrary } = useAddFromLibrary(project);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) =>
      setAppActive(state === 'active'),
    );

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (!hasPermission && canRequestPermission) {
      void requestPermission();
    }
  }, [hasPermission, canRequestPermission, requestPermission]);

  // Keep a fresh GPS fix while the camera is open, so each photo can record where it was taken.
  // Asked only after the camera is allowed: Android shows one permission prompt at a time,
  // and a second request made while the first is open comes back refused without a prompt.
  useEffect(() => {
    if (!hasPermission) return;
    let subscription: Location.LocationSubscription | null = null;
    void (async () => {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (permission.granted) {
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.High, distanceInterval: 5, timeInterval: 5000 },
          () => undefined,
        );
      }
    })();

    return () => subscription?.remove();
  }, [hasPermission]);

  // The tag sheet covers only part of the screen, so the camera keeps running behind it.
  useFocusEffect(useCallback(() => setTagSheetOpen(false), []));
  const cameraVisible = isFocused || tagSheetOpen;
  const cameraRunning = hasPermission && cameraVisible && appActive;

  const tagsOn = onIds
    .map((id) => tags?.find((tag) => tag.public_id === id))
    .filter((tag) => tag !== undefined);
  const tagRow = [
    ...tagsOn,
    ...mostUsed((tags ?? []).filter((tag) => !onIds.includes(tag.public_id))).slice(0, CAMERA_TAGS),
  ];

  const toggleTag = (id: string) =>
    router.setParams({
      tags: (onIds.includes(id) ? onIds.filter((other) => other !== id) : [...onIds, id]).join(','),
    });

  const openTagSheet = () => {
    setTagSheetOpen(true);
    router.push({
      pathname: '/projects/[projectId]/camera-tags',
      params: { projectId: project.public_id, tags: onIds.join(',') },
    });
  };

  /** Close the camera; when tags were on, say what the new photos got. */
  const close = () => {
    if (takenHere > 0 && tagsOn.length > 0) {
      const captures = takenIds.join(',');
      toast({
        title: `${takenHere} ${takenHere === 1 ? 'photo' : 'photos'} added.`,
        message: `Tagged ${tagsOn.map((tag) => tag.name).join(', ')}`,
        action: {
          label: 'Change',
          // The camera has closed by then, so this uses the app's router rather than the screen's.
          onPress: () =>
            appRouter.push({
              pathname: '/projects/[projectId]/tags/apply',
              params: { projectId: project.public_id, captures },
            }),
        },
      });
    }
    router.back();
  };

  // Pinching is handled by the camera itself; this keeps the zoom buttons in step with it.
  useEffect(() => {
    if (!cameraRunning) return;

    const read = () => {
      const controller = camera.current?.controller;
      if (!controller) return;

      const next = zoomLevels({
        zoom: controller.zoom,
        displayZoom: controller.displayableZoomFactor,
        minZoom: controller.minZoom,
        maxZoom: controller.maxZoom,
        lensSwitchFactors: device?.zoomLensSwitchFactors ?? [],
      });
      setLevels((current) =>
        current.length === next.length && current.every((level, i) => level.zoom === next[i].zoom)
          ? current
          : next,
      );
      setDisplayZoom(controller.displayableZoomFactor);
    };
    const timer = setInterval(read, ZOOM_READ_MS);

    return () => clearInterval(timer);
  }, [cameraRunning, device]);

  const zoomTo = (level: ZoomLevel) => {
    void camera.current?.startZoomAnimation(level.zoom, ZOOM_RATE).catch(() => undefined);
  };

  const takePhoto = useCallback(async () => {
    const started = Date.now();
    inFlight.current += 1;
    setTakenHere((count) => count + 1);

    try {
      const photo = await photoOutput.capturePhotoToFile(
        { flashMode: flash, enableShutterSound: true },
        {},
      );
      const { id, uri } = await saveCapture(
        photo.filePath,
        project,
        new Date(started),
        onIds,
        checklistItemId,
      );
      setTakenIds((current) => [...current, id]);
      setPile((current) => [uri, ...current].slice(0, PILE_SIZE));
      setError(null);
    } catch (captureError) {
      setTakenHere((count) => count - 1);
      setError(
        captureError instanceof Error ? captureError.message : 'The photo could not be saved.',
      );
    } finally {
      inFlight.current -= 1;
    }
  }, [checklistItemId, flash, onIds, photoOutput, project]);

  // Ask Android again even when it was refused before: it shows the prompt if it still can,
  // and only when it can't does the member need the phone's settings.
  const askForCamera = async () => {
    if (!(await requestPermission())) {
      await Linking.openSettings();
    }
  };

  const lit = activeLevel(levels, displayZoom);

  if (!hasPermission) {
    return (
      <View style={[styles.permission, { paddingTop: insets.top + spacing.xl }]}>
        <AppText variant="heading" style={styles.light}>
          Camera access needed
        </AppText>
        <AppText style={styles.lightMuted}>
          JobLens uses the camera to take project photos. They are saved on this phone and upload to{' '}
          {project.name} when you have service.
        </AppText>
        <Pressable
          accessibilityRole="button"
          onPress={() => void askForCamera()}
          style={styles.permissionButton}
        >
          <AppText variant="label" style={styles.permissionButtonText}>
            {canRequestPermission ? 'Allow camera' : 'Open Settings'}
          </AppText>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.back()}>
          <AppText variant="label" style={styles.light}>
            Not now
          </AppText>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Camera
        style={StyleSheet.absoluteFill}
        ref={camera}
        device={device ?? 'back'}
        isActive={cameraVisible && appActive}
        outputs={[photoOutput]}
        enableNativeZoomGesture
        enableNativeTapToFocusGesture
        onError={(cameraError) => setError(cameraError.message)}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <Pressable
          accessibilityLabel="Close camera"
          accessibilityRole="button"
          onPress={close}
          style={styles.barButton}
        >
          <Icon name="x" size={24} color={colors.background} />
        </Pressable>
        <View style={styles.title}>
          <AppText variant="label" numberOfLines={1} style={styles.light}>
            {project.name}
          </AppText>
          {checklistItemId ? (
            <View style={styles.forItem} accessibilityLabel={`For ${params.itemTitle ?? 'item'}`}>
              <Icon name="clipboard-check" size={14} color={colors.background} />
              <AppText variant="caption" style={styles.lightMuted}>
                For
              </AppText>
              <AppText variant="label" numberOfLines={1} style={[styles.light, styles.shrink]}>
                {params.itemTitle}
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" style={styles.lightMuted}>
              {waiting > 0 ? `${waiting} waiting to upload` : 'All photos uploaded'}
            </AppText>
          )}
          {tagsOn.length > 0 ? (
            <AppText variant="caption" numberOfLines={1} style={styles.light}>
              Tagging {tagsOn.map((tag) => tag.name).join(', ')}
            </AppText>
          ) : null}
          <CameraStatusPill />
        </View>
        <Pressable
          accessibilityLabel={flashLabels[flash]}
          accessibilityRole="button"
          onPress={() => setFlash(flashModes[(flashModes.indexOf(flash) + 1) % flashModes.length])}
          style={styles.barButton}
        >
          <Icon
            name={flashIcons[flash]}
            size={24}
            color={colors.background}
            filled={flash === 'on'}
          />
          {flash === 'auto' ? (
            <AppText variant="micro" style={styles.flashAuto}>
              A
            </AppText>
          ) : null}
        </Pressable>
      </View>

      {(error || lowStorage) && (
        <View style={styles.notice}>
          <AppText variant="caption" style={styles.light}>
            {error ??
              'This phone is almost full. Photos waiting to upload are kept, but free up space soon.'}
          </AppText>
        </View>
      )}

      {levels.length > 1 ? (
        // A slim column on the right edge, widest lens at the bottom, so the tag row can sit by the shutter.
        <View
          style={[styles.zoom, { right: insets.right + spacing.md }]}
          accessibilityRole="radiogroup"
          accessibilityLabel="Zoom"
        >
          {[...levels].reverse().map((level) => {
            const active = level === lit;

            return (
              <Pressable
                key={level.display}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                accessibilityLabel={`Zoom ${level.display} times`}
                hitSlop={4}
                onPress={() => zoomTo(level)}
                style={[styles.zoomLevel, active && styles.zoomLevelActive]}
              >
                <AppText variant="caption" style={active ? styles.zoomTextActive : styles.light}>
                  {active ? `${zoomLabel(displayZoom)}×` : zoomLabel(level.display)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <View style={[styles.tagRow, { bottom: insets.bottom + TAGS_ABOVE_BAR }]}>
        <ChipRow inset={spacing.lg}>
          <CameraTagChip label="Tags" state="tags" onPress={openTagSheet} />
          {tagRow.map((tag) => (
            <CameraTagChip
              key={tag.public_id}
              label={tag.name}
              state={onIds.includes(tag.public_id) ? 'on' : 'off'}
              onPress={() => toggleTag(tag.public_id)}
            />
          ))}
        </ChipRow>
      </View>

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.lg }]}>
        <Pressable
          accessibilityLabel="Upload from library"
          accessibilityRole="button"
          onPress={() => void addFromLibrary()}
          style={styles.counter}
        >
          <View style={styles.iconButton}>
            <Icon name="images" size={22} color={colors.background} />
          </View>
          <AppText variant="caption" style={styles.lightMuted}>
            Library
          </AppText>
        </Pressable>
        <ActionButton icon="camera" label="Take photo" onPress={() => void takePhoto()} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${takenHere} taken. Close the camera to see them.`}
          disabled={takenHere === 0}
          onPress={close}
          style={styles.counter}
        >
          {takenHere > 0 ? (
            <View style={styles.pile}>
              {pile
                .map((uri, index) => (
                  <Image
                    key={uri}
                    source={{ uri }}
                    style={[styles.pileImage, pileTilt[index]]}
                    accessibilityIgnoresInvertColors
                  />
                ))
                .reverse()}
              <View style={styles.pileCount}>
                <AppText variant="micro" style={styles.pileCountText}>
                  {takenHere}
                </AppText>
              </View>
            </View>
          ) : null}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  light: { color: colors.background },
  lightMuted: { color: '#D0D5DD' },
  topBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    backgroundColor: 'rgba(16, 24, 40, 0.55)',
  },
  title: { flex: 1, alignItems: 'center' },
  forItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    maxWidth: '100%',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  shrink: { flexShrink: 1 },
  // Close and flash: bare icons, like the app's other top bars.
  barButton: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    borderRadius: layout.radius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  notice: {
    position: 'absolute',
    top: 140,
    left: spacing.lg,
    right: spacing.lg,
    padding: spacing.md,
    borderRadius: layout.radius,
    backgroundColor: 'rgba(16, 24, 40, 0.8)',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    backgroundColor: 'rgba(16, 24, 40, 0.55)',
  },
  counter: { width: 88, alignItems: 'center', gap: spacing.xs },
  flashAuto: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    color: colors.background,
    fontWeight: '700',
  },
  tagRow: { position: 'absolute', left: spacing.lg, right: spacing.lg },
  zoom: {
    position: 'absolute',
    top: '38%',
    flexDirection: 'column',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: 24,
    backgroundColor: 'rgba(16, 24, 40, 0.55)',
  },
  zoomLevel: {
    minWidth: 36,
    height: 36,
    borderRadius: 18,
    paddingHorizontal: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomLevelActive: { minWidth: 44, backgroundColor: 'rgba(255, 255, 255, 0.22)' },
  zoomTextActive: { color: '#FFB48A', fontWeight: '600' },
  pile: { width: PILE_PHOTO, height: PILE_PHOTO },
  pileImage: {
    ...StyleSheet.absoluteFill,
    borderRadius: layout.radius,
    borderWidth: 2,
    borderColor: colors.background,
    backgroundColor: colors.text,
  },
  pileCount: {
    position: 'absolute',
    top: -8,
    right: -10,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  pileCountText: { color: colors.text, fontWeight: '700' },
  permission: {
    flex: 1,
    backgroundColor: colors.text,
    paddingHorizontal: spacing.gutter,
    gap: spacing.lg,
  },
  permissionButton: {
    minHeight: layout.touchTarget,
    borderRadius: layout.radius,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  permissionButtonText: { color: colors.onBrand },
});
