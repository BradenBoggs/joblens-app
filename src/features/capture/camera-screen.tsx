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
import { AppState, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Camera,
  type CameraRef,
  CommonResolutions,
  type FlashMode,
  type Recorder,
  useCameraDevice,
  useCameraPermission,
  useMicrophonePermission,
  usePhotoOutput,
  useVideoOutput,
} from 'react-native-vision-camera';

import { AppText } from '@/components/app-text';
import { useToast } from '@/components/toast';
import { ActionButton } from '@/components/shell/bottom-bar';
import { CameraStatusPill } from '@/features/connection/connection-bar';
import { useTags } from '@/features/tags/use-tags';
import { capturesQuery, pendingCountsByProjectQuery } from '@/features/uploads/captures';
import { colors, layout, spacing } from '@/theme/tokens';

import { mediaCount } from './media-count';
import { RecordButton, RecordingTimer } from './record-button';
import { type CaptureProject, LOW_STORAGE_BYTES, saveCapture, saveVideo } from './save-capture';
import { useAddFromLibrary } from './use-add-from-library';
import { activeLevel, type ZoomLevel, zoomLabel, zoomLevels } from './zoom-levels';

const flashModes: FlashMode[] = ['off', 'auto', 'on'];
const flashIcons = { off: 'zap-off', auto: 'zap', on: 'zap' } as const;
const flashLabels = { off: 'Flash off', auto: 'Flash automatic', on: 'Flash on' } as const;

type Mode = 'photo' | 'video';

/** The largest video the web accepts (10 GB); the recording stops there and is kept. */
const MAX_VIDEO_BYTES = 10 * 1024 * 1024 * 1024;

/** How many of the latest photos show in the pile. */
const PILE_SIZE = 3;
/** How fast a tap on a zoom button zooms. */
const ZOOM_RATE = 4;
/** How often the zoom buttons catch up with a pinch. */
const ZOOM_READ_MS = 200;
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

/**
 * Full-screen photo and video capture for one project. Capture never waits for the network:
 * each photo or video is saved on the phone and joins the upload queue.
 */
export function CameraScreen({ project }: { project: CaptureProject }) {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  // The tags that are on live in the address, so the tag sheet can hand back a choice
  // and closing the camera turns them all off.
  const params = useLocalSearchParams<{ tags?: string }>();
  const onIds = useMemo(
    () => (params.tags ? params.tags.split(',').filter(Boolean) : []),
    [params.tags],
  );
  const { tags } = useTags(project.public_id);
  const [mode, setMode] = useState<Mode>('photo');
  const [tagSheetOpen, setTagSheetOpen] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const microphone = useMicrophonePermission();
  const photoOutput = usePhotoOutput({
    containerFormat: 'jpeg',
    qualityPrioritization: 'balanced',
  });
  // 1080p MP4, which every browser plays (Braden, 2026-12-07). Sound only when the microphone is allowed.
  const videoOutput = useVideoOutput({
    targetResolution: CommonResolutions.FHD_16_9,
    enableAudio: microphone.hasPermission,
    fileType: 'mp4',
  });
  const [flash, setFlash] = useState<FlashMode>('off');
  const [light, setLight] = useState(false);
  const recorder = useRef<Recorder | null>(null);
  const [recordingSince, setRecordingSince] = useState<Date | null>(null);
  // All of the phone's back lenses as one camera, so zoom moves between them like the phone's own camera.
  const device = useCameraDevice('back', {
    physicalDevices: ['ultra-wide-angle', 'wide-angle', 'telephoto'],
  });
  const camera = useRef<CameraRef>(null);
  const [levels, setLevels] = useState<ZoomLevel[]>([]);
  const [displayZoom, setDisplayZoom] = useState(1);
  const [takenHere, setTakenHere] = useState({ photos: 0, videos: 0 });
  const takenCount = takenHere.photos + takenHere.videos;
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

  const openTagSheet = () => {
    setTagSheetOpen(true);
    router.push({
      pathname: '/projects/[projectId]/camera-tags',
      params: { projectId: project.public_id, tags: onIds.join(',') },
    });
  };

  /** Close the camera; when tags were on, say what the new photos and videos got. */
  const close = () => {
    if (recorder.current) return;
    if (takenCount > 0 && tagsOn.length > 0) {
      const captures = takenIds.join(',');
      toast({
        title: `${mediaCount(takenHere)} added.`,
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
    setTakenHere((count) => ({ ...count, photos: count.photos + 1 }));

    try {
      const photo = await photoOutput.capturePhotoToFile(
        { flashMode: flash, enableShutterSound: true },
        {},
      );
      const { id, uri } = await saveCapture(photo.filePath, project, new Date(started), onIds);
      setTakenIds((current) => [...current, id]);
      setPile((current) => [uri, ...current].slice(0, PILE_SIZE));
      setError(null);
    } catch (captureError) {
      setTakenHere((count) => ({ ...count, photos: count.photos - 1 }));
      setError(
        captureError instanceof Error ? captureError.message : 'The photo could not be saved.',
      );
    } finally {
      inFlight.current -= 1;
    }
  }, [flash, onIds, photoOutput, project]);

  /** Keep a finished recording: save it to the phone and queue it, like a photo. */
  const keepVideo = useCallback(
    async (filePath: string, startedAt: Date) => {
      try {
        const { id, posterUri } = await saveVideo(filePath, project, startedAt, onIds);
        setTakenHere((count) => ({ ...count, videos: count.videos + 1 }));
        setTakenIds((current) => [...current, id]);
        if (posterUri) setPile((current) => [posterUri, ...current].slice(0, PILE_SIZE));
        setError(null);
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'The video could not be saved.');
      }
    },
    [onIds, project],
  );

  const startRecording = useCallback(async () => {
    if (recorder.current) return;

    try {
      // iPhone records HEVC unless told otherwise; H.264 plays in every browser.
      if (Platform.OS === 'ios') {
        await videoOutput.setOutputSettings({ codec: 'h264' });
      }
      const next = await videoOutput.createRecorder({ maxFileSize: MAX_VIDEO_BYTES });
      const startedAt = new Date();
      recorder.current = next;
      await next.startRecording(
        (filePath) => {
          recorder.current = null;
          setRecordingSince(null);
          void keepVideo(filePath, startedAt);
        },
        (recordError) => {
          recorder.current = null;
          setRecordingSince(null);
          setError(recordError.message);
        },
      );
      setRecordingSince(startedAt);
    } catch (recordError) {
      recorder.current = null;
      setRecordingSince(null);
      setError(recordError instanceof Error ? recordError.message : 'Recording could not start.');
    }
  }, [keepVideo, videoOutput]);

  const stopRecording = useCallback(() => {
    void recorder.current?.stopRecording().catch(() => undefined);
  }, []);

  // Leaving the app (a call, the home screen) stops the recording and keeps it.
  useEffect(() => {
    if (!appActive || !isFocused) stopRecording();
  }, [appActive, isFocused, stopRecording]);

  /** Switch between Photo and Video. Video asks for the microphone the first time. */
  const switchMode = (next: Mode) => {
    if (recordingSince || next === mode) return;
    setMode(next);
    setLight(false);
    if (next === 'video' && !microphone.hasPermission && microphone.canRequestPermission) {
      void microphone.requestPermission();
    }
  };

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
        outputs={mode === 'photo' ? [photoOutput] : [videoOutput]}
        torchMode={mode === 'video' && light ? 'on' : 'off'}
        enableNativeZoomGesture
        enableNativeTapToFocusGesture
        onError={(cameraError) => setError(cameraError.message)}
      />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        {recordingSince ? (
          <>
            <View style={styles.barButton} />
            <View style={styles.title}>
              <RecordingTimer since={recordingSince} />
            </View>
            <View style={styles.barButton} />
          </>
        ) : (
          <>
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
              {waiting > 0 ? (
                <AppText variant="caption" style={styles.lightMuted}>
                  {waiting} waiting
                </AppText>
              ) : null}
              <CameraStatusPill />
            </View>
            <Pressable
              accessibilityLabel="Upload from library"
              accessibilityRole="button"
              onPress={() => void addFromLibrary()}
              style={styles.barButton}
            >
              <Icon name="cloud-upload" size={24} color={colors.background} />
            </Pressable>
          </>
        )}
      </View>

      {error || lowStorage ? (
        <View style={styles.notice}>
          <AppText variant="caption" style={styles.light}>
            {error ?? 'This phone is almost full. Free up space soon.'}
          </AppText>
        </View>
      ) : mode === 'video' && !microphone.hasPermission ? (
        <View style={[styles.notice, styles.noticeRow]}>
          <Icon name="mic-off" size={20} color={colors.background} />
          <AppText variant="caption" style={[styles.light, styles.noticeText]}>
            No sound. Microphone is off.
          </AppText>
          <Pressable
            accessibilityRole="button"
            onPress={() => void Linking.openSettings()}
            style={styles.noticeButton}
          >
            <AppText variant="label" style={styles.light}>
              Settings
            </AppText>
          </Pressable>
        </View>
      ) : null}

      {/* Flash for photos, a light that stays on for video; just above zoom. */}
      <Pressable
        accessibilityLabel={
          mode === 'video' ? (light ? 'Light on' : 'Light off') : flashLabels[flash]
        }
        accessibilityRole="button"
        onPress={() =>
          mode === 'video'
            ? setLight((on) => !on)
            : setFlash(flashModes[(flashModes.indexOf(flash) + 1) % flashModes.length])
        }
        style={[styles.flash, { right: insets.right + spacing.md }]}
      >
        {mode === 'video' ? (
          <Icon
            name={light ? 'flashlight' : 'flashlight-off'}
            size={22}
            color={colors.background}
          />
        ) : (
          <>
            <Icon
              name={flashIcons[flash]}
              size={22}
              color={colors.background}
              filled={flash === 'on'}
            />
            {flash === 'auto' ? (
              <AppText variant="micro" style={styles.flashAuto}>
                A
              </AppText>
            ) : null}
          </>
        )}
      </Pressable>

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

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.lg }]}>
        {recordingSince ? null : (
          <View
            style={styles.modes}
            accessibilityRole="radiogroup"
            accessibilityLabel="Camera mode"
          >
            {(['video', 'photo'] as const).map((option) => (
              <Pressable
                key={option}
                accessibilityRole="radio"
                accessibilityState={{ checked: mode === option }}
                hitSlop={8}
                onPress={() => switchMode(option)}
              >
                <AppText variant="label" style={mode === option ? styles.modeOn : styles.mode}>
                  {option === 'video' ? 'VIDEO' : 'PHOTO'}
                </AppText>
              </Pressable>
            ))}
          </View>
        )}
        <View style={styles.bottomRow}>
          {recordingSince ? (
            <View style={styles.counter} />
          ) : (
            <Pressable
              accessibilityLabel={tagsOn.length > 0 ? `Tags, ${tagsOn.length} on` : 'Tags'}
              accessibilityRole="button"
              onPress={openTagSheet}
              style={styles.counter}
            >
              <View style={styles.iconButton}>
                <Icon name="tag" size={22} color={colors.background} />
                {tagsOn.length > 0 ? (
                  <View style={styles.badge}>
                    <AppText variant="micro" style={styles.badgeText}>
                      {tagsOn.length}
                    </AppText>
                  </View>
                ) : null}
              </View>
              <AppText variant="caption" style={styles.lightMuted}>
                Tags
              </AppText>
            </Pressable>
          )}
          {mode === 'photo' ? (
            <ActionButton icon="camera" label="Take photo" onPress={() => void takePhoto()} />
          ) : (
            <RecordButton
              recording={recordingSince !== null}
              onPress={() => (recordingSince ? stopRecording() : void startRecording())}
            />
          )}
          {recordingSince ? (
            <View style={styles.counter} />
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${mediaCount(takenHere)} taken. Close the camera to see them.`}
              disabled={takenCount === 0}
              onPress={close}
              style={styles.counter}
            >
              {takenCount > 0 ? (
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
                      {takenCount}
                    </AppText>
                  </View>
                </View>
              ) : null}
            </Pressable>
          )}
        </View>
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
  noticeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  noticeText: { flex: 1 },
  noticeButton: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderRadius: layout.radius,
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    backgroundColor: 'rgba(16, 24, 40, 0.55)',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modes: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl },
  mode: { color: '#D0D5DD', letterSpacing: 1 },
  modeOn: { color: '#FFB48A', letterSpacing: 1 },
  badge: {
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
  badgeText: { color: colors.text, fontWeight: '700' },
  flash: {
    position: 'absolute',
    top: '24%',
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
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
