import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  Image,
  Rect,
  type SkImage,
} from '@shopify/react-native-skia';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from 'react-native-gesture-handler';
import { useDerivedValue, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, spacing } from '@/theme/tokens';

import {
  type Annotation,
  annotationAt,
  annotationBounds,
  dragHandle,
  type Handle,
  handlePosition,
  handlesFor,
  isUsable,
  type MarkupTool,
  moveAnnotation,
  thinPath,
} from './annotations';
import { MarkupMarks, measureLabelAt } from './markup-marks';

const MAXIMUM_ZOOM = 5;
/** How far from a handle or a line a finger may land, in screen points. */
const TOUCH_SLOP = 22;
const HANDLE_RADIUS = 8;

type Point = { x: number; y: number };

type Drag =
  | { kind: 'draw'; id: string; from: Point }
  | { kind: 'move'; id: string; last: Point }
  | { kind: 'handle'; id: string; handle: Handle }
  | null;

export type MarkupStageProps = {
  image: SkImage | null;
  marks: Annotation[];
  selectedId: string | null;
  editingTextId: string | null;
  tool: MarkupTool;
  color: string;
  strokeWidth: number;
  newId: () => string;
  /** The waiting badge, for a photo not on JobLens yet. */
  waiting: boolean;
  onSelect: (id: string | null) => void;
  /** A drag began: the marks before it become one undo step. */
  onStart: () => void;
  onChange: (marks: Annotation[]) => void;
  onFinish: () => void;
  /** Tapped with Text, or tapped the selected label: type into it. */
  onEditText: (label: Annotation | null, at: Point) => void;
  onCopy: () => void;
  onDelete: () => void;
};

/**
 * The photo and its marks. One finger draws with the tool, or moves and resizes the
 * selected mark; a tap selects. Two fingers pinch to zoom and move around.
 */
export function MarkupStage(props: MarkupStageProps) {
  const { image, marks, selectedId } = props;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const scale = useSharedValue(1);
  const offsetX = useSharedValue(0);
  const offsetY = useSharedValue(0);
  const [zoomPercent, setZoomPercent] = useState(100);
  const drag = useRef<Drag>(null);
  // Handlers read the latest props without making the gestures again.
  const latest = useRef(props);
  // The marks as the drag has left them, ahead of the next render.
  const working = useRef(marks);
  useLayoutEffect(() => {
    latest.current = props;
    if (!drag.current) working.current = props.marks;
  });
  const change = (next: Annotation[]) => {
    working.current = next;
    latest.current.onChange(next);
  };

  // Where the photo sits in the stage when not zoomed: as large as fits, centred.
  const photo = useMemo(() => {
    if (!image || size.width === 0) return null;
    const fit = Math.min(size.width / image.width(), size.height / image.height());
    const width = image.width() * fit;
    const height = image.height() * fit;

    return { x: (size.width - width) / 2, y: (size.height - height) / 2, width, height };
  }, [image, size]);
  const aspect = photo ? photo.height / photo.width : 1;
  const measure = useMemo(() => measureLabelAt(photo?.width ?? 1), [photo?.width]);

  const transform = useDerivedValue(() => [
    { translateX: offsetX.get() },
    { translateY: offsetY.get() },
    { scale: scale.get() },
  ]);

  /** A touch on the screen, as a share of the photo. */
  const toPhoto = (x: number, y: number): Point => {
    if (!photo) return { x: 0, y: 0 };
    const stageX = (x - offsetX.get()) / scale.get();
    const stageY = (y - offsetY.get()) / scale.get();

    return { x: (stageX - photo.x) / photo.width, y: (stageY - photo.y) / photo.height };
  };
  /** Screen points as a share of the photo's width, at the current zoom. */
  const shareOf = (points: number) => (photo ? points / (photo.width * scale.get()) : 0);

  const handleAt = (point: Point): Handle | null => {
    const selected = latest.current.marks.find((item) => item.id === latest.current.selectedId);
    if (!selected) return null;
    const reach = shareOf(TOUCH_SLOP);

    return (
      handlesFor(selected).find((handle) => {
        const at = handlePosition(selected, handle, aspect, measure);

        return Math.hypot(at.x - point.x, (at.y - point.y) * aspect) <= reach;
      }) ?? null
    );
  };

  const begin = (x: number, y: number) => {
    const current = latest.current;
    const point = toPhoto(x, y);
    const handle = handleAt(point);
    if (handle && current.selectedId) {
      drag.current = { kind: 'handle', id: current.selectedId, handle };
      current.onStart();

      return;
    }
    const touched = annotationAt(working.current, point, aspect, shareOf(TOUCH_SLOP), measure);
    if (touched && touched.id === current.selectedId) {
      drag.current = { kind: 'move', id: touched.id, last: point };
      current.onStart();

      return;
    }
    if (current.tool === 'text') {
      drag.current = null;

      return;
    }
    const id = current.newId();
    const base = { id, color: current.color, stroke_width: current.strokeWidth };
    const start = { x: Math.min(1, Math.max(0, point.x)), y: Math.min(1, Math.max(0, point.y)) };
    const mark: Annotation =
      current.tool === 'pen' || current.tool === 'arrow'
        ? { ...base, type: current.tool, points: [start.x, start.y, start.x, start.y] }
        : { ...base, type: current.tool, x: start.x, y: start.y, width: 0, height: 0 };
    drag.current = { kind: 'draw', id, from: start };
    current.onSelect(null);
    current.onStart();
    change([...working.current, mark]);
  };

  const move = (x: number, y: number) => {
    const active = drag.current;
    if (!active) return;
    const point = toPhoto(x, y);
    const clamped = { x: Math.min(1, Math.max(0, point.x)), y: Math.min(1, Math.max(0, point.y)) };
    const update = (edit: (item: Annotation) => Annotation) =>
      change(working.current.map((item) => (item.id === active.id ? edit(item) : item)));

    if (active.kind === 'handle') {
      update((item) => dragHandle(item, active.handle, point, aspect, measure));
    } else if (active.kind === 'move') {
      update((item) => moveAnnotation(item, point.x - active.last.x, point.y - active.last.y));
      drag.current = { ...active, last: point };
    } else {
      update((item) => {
        if (item.type === 'pen') return { ...item, points: [...item.points, clamped.x, clamped.y] };
        if (item.type === 'arrow') {
          return { ...item, points: [active.from.x, active.from.y, clamped.x, clamped.y] };
        }
        if (item.type === 'text') return item;

        return {
          ...item,
          x: Math.min(active.from.x, clamped.x),
          y: Math.min(active.from.y, clamped.y),
          width: Math.abs(clamped.x - active.from.x),
          height: Math.abs(clamped.y - active.from.y),
        };
      });
    }
  };

  const end = () => {
    const current = latest.current;
    const active = drag.current;
    if (!active) return;
    if (active.kind === 'draw') {
      const drawn = working.current.find((item) => item.id === active.id);
      if (drawn && isUsable(drawn)) {
        change(
          working.current.map((item) =>
            item.id === drawn.id && item.type === 'pen'
              ? { ...item, points: thinPath(item.points) }
              : item,
          ),
        );
      } else {
        change(working.current.filter((item) => item.id !== active.id));
      }
    }
    drag.current = null;
    current.onFinish();
  };

  const tap = (x: number, y: number) => {
    const current = latest.current;
    const point = toPhoto(x, y);
    if (point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) {
      current.onSelect(null);

      return;
    }
    const touched = annotationAt(current.marks, point, aspect, shareOf(TOUCH_SLOP), measure);
    if (touched && touched.type === 'text' && touched.id === current.selectedId) {
      current.onEditText(touched, point);
    } else if (touched) {
      current.onSelect(touched.id);
    } else if (current.tool === 'text') {
      current.onEditText(null, point);
    } else {
      current.onSelect(null);
    }
  };

  const showZoom = (value: number) => setZoomPercent(Math.round(value * 10) * 10);

  const draw = usePanGesture({
    maxPointers: 1,
    minDistance: 4,
    runOnJS: true,
    onActivate: (event) => begin(event.x, event.y),
    onUpdate: (event) => move(event.x, event.y),
    onDeactivate: () => end(),
  });
  const select = useTapGesture({ runOnJS: true, onActivate: (event) => tap(event.x, event.y) });
  const pinch = usePinchGesture({
    onUpdate: (event) => {
      'worklet';
      const next = Math.min(MAXIMUM_ZOOM, Math.max(1, scale.get() * event.scaleChange));
      // Keep the point between the fingers where it is.
      offsetX.set(event.focalX - (event.focalX - offsetX.get()) * (next / scale.get()));
      offsetY.set(event.focalY - (event.focalY - offsetY.get()) * (next / scale.get()));
      scale.set(next);
      scheduleOnRN(showZoom, next);
    },
    onDeactivate: () => {
      'worklet';
      if (scale.get() < 1.05) {
        scale.set(1);
        offsetX.set(0);
        offsetY.set(0);
        scheduleOnRN(showZoom, 1);
      }
    },
  });
  const pan = usePanGesture({
    minPointers: 2,
    onUpdate: (event) => {
      'worklet';
      if (scale.get() === 1) return;
      offsetX.set(offsetX.get() + event.changeX);
      offsetY.set(offsetY.get() + event.changeY);
    },
  });
  const zoom = useSimultaneousGestures(pinch, pan);
  const gestures = useCompetingGestures(zoom, draw, select);

  const selected = marks.find((item) => item.id === selectedId) ?? null;
  const editing = props.editingTextId !== null;

  const onLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize({ width, height });
  };

  // Copy and Delete sit just above the selected mark, on the screen.
  const actions = (() => {
    if (!selected || !photo || editing) return null;
    const box = annotationBounds(selected, aspect, measure);
    const left = (photo.x + (box.x + box.width / 2) * photo.width) * scale.get() + offsetX.get();
    const top = (photo.y + box.y * photo.height) * scale.get() + offsetY.get();

    return {
      left: Math.min(Math.max(left - 90, spacing.sm), size.width - 180 - spacing.sm),
      top: Math.max(top - 56, spacing.sm),
    };
  })();

  return (
    <View style={styles.stage} onLayout={onLayout}>
      <GestureDetector gesture={gestures}>
        <View style={StyleSheet.absoluteFill}>
          {photo && image ? (
            <Canvas style={StyleSheet.absoluteFill}>
              <Group transform={transform}>
                <Image
                  image={image}
                  x={photo.x}
                  y={photo.y}
                  width={photo.width}
                  height={photo.height}
                  fit="fill"
                />
                <Group transform={[{ translateX: photo.x }, { translateY: photo.y }]}>
                  <MarkupMarks annotations={marks} width={photo.width} height={photo.height} />
                  {selected ? (
                    <Selection
                      item={selected}
                      width={photo.width}
                      height={photo.height}
                      aspect={aspect}
                      measure={measure}
                    />
                  ) : null}
                </Group>
              </Group>
            </Canvas>
          ) : null}
        </View>
      </GestureDetector>
      {photo && props.waiting ? (
        <View
          style={[styles.badge, { top: photo.y + spacing.sm, left: photo.x + photo.width - 36 }]}
          pointerEvents="none"
          accessibilityLabel="Not uploaded yet"
        >
          <Icon name="cloud-upload" size={16} color={colors.onDark} />
        </View>
      ) : null}
      {zoomPercent > 100 ? (
        <View style={styles.zoom} pointerEvents="none">
          <AppText variant="micro" style={styles.zoomText}>
            {zoomPercent}%
          </AppText>
        </View>
      ) : null}
      {actions ? (
        <View style={[styles.actions, actions]}>
          <Pressable accessibilityRole="button" onPress={props.onCopy} style={styles.action}>
            <Icon name="copy" size={18} color={colors.text} />
            <AppText variant="label">Copy</AppText>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={props.onDelete} style={styles.action}>
            <Icon name="trash-2" size={18} color={colors.danger} />
            <AppText variant="label" style={styles.danger}>
              Delete
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** A dashed box around the selected mark, with its handles. */
function Selection({
  item,
  width,
  height,
  aspect,
  measure,
}: {
  item: Annotation;
  width: number;
  height: number;
  aspect: number;
  measure: ReturnType<typeof measureLabelAt>;
}) {
  const box = annotationBounds(item, aspect, measure);
  const pad = 4;

  return (
    <Group>
      {item.type === 'arrow' ? null : (
        <Rect
          x={box.x * width - pad}
          y={box.y * height - pad}
          width={box.width * width + pad * 2}
          height={box.height * height + pad * 2}
          color="#ffffff"
          style="stroke"
          strokeWidth={1.5}
        >
          <DashPathEffect intervals={[5, 4]} />
        </Rect>
      )}
      {handlesFor(item).map((handle) => {
        const at = handlePosition(item, handle, aspect, measure);

        return (
          <Group key={handle}>
            <Circle cx={at.x * width} cy={at.y * height} r={HANDLE_RADIUS} color="#ffffff" />
            <Circle
              cx={at.x * width}
              cy={at.y * height}
              r={HANDLE_RADIUS}
              color={colors.secondary}
              style="stroke"
              strokeWidth={1.5}
            />
          </Group>
        );
      })}
    </Group>
  );
}

const styles = StyleSheet.create({
  stage: { flex: 1, overflow: 'hidden' },
  badge: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoom: {
    position: 'absolute',
    top: spacing.md,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
  },
  zoomText: { color: colors.onDark, fontWeight: '600' },
  actions: {
    position: 'absolute',
    width: 180,
    flexDirection: 'row',
    borderRadius: 12,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  action: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  danger: { color: colors.danger },
});
