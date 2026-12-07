/**
 * Markup marks, in the same shape the web editor and `POST .../annotations` use. Every
 * position is a share of the photo (0 to 1): x of its width, y of its height. Line
 * widths and label sizes are shares of the photo's width, so the marks keep their look
 * at any size. Limits match joblens `resources/shared/media-annotation-limits.json`.
 */
export type AnnotationBase = { id: string; color: string; stroke_width: number };
export type PenAnnotation = AnnotationBase & { type: 'pen'; points: number[] };
/** Exactly two points: where it starts, then where it points. */
export type ArrowAnnotation = AnnotationBase & { type: 'arrow'; points: number[] };
type Box = { x: number; y: number; width: number; height: number };
export type RectangleAnnotation = AnnotationBase & Box & { type: 'rectangle' };
export type CircleAnnotation = AnnotationBase & Box & { type: 'circle' };
export type TextAnnotation = AnnotationBase & {
  type: 'text';
  x: number;
  y: number;
  text: string;
  font_size: number;
  /** White text on a tag of the mark's color. Labels saved before this field are plain. */
  filled?: boolean;
};
export type Annotation =
  PenAnnotation | ArrowAnnotation | RectangleAnnotation | CircleAnnotation | TextAnnotation;
export type MarkupTool = Annotation['type'];

/** One saved version of a photo's markup, as JobLens returns it. */
export type AnnotationSet = {
  id: string;
  version: number;
  annotation_data: Annotation[];
  creator_name: string;
  created_at: string;
};

export const annotationLimits = {
  maximumAnnotations: 200,
  maximumStrokeCoordinates: 4000,
  maximumTotalPoints: 20000,
  minimumShapeDimension: 0.0001,
  maximumTextCharacters: 500,
} as const;

/** Ink colors, the same six as the web editor. They are saved with the photo, so they never follow the app theme. */
export const markupColors = [
  { name: 'Orange', value: '#ea580c' },
  { name: 'Red', value: '#dc2626' },
  { name: 'Yellow', value: '#facc15' },
  { name: 'Blue', value: '#0284c7' },
  { name: 'White', value: '#ffffff' },
  { name: 'Black', value: '#000000' },
] as const;

export const markupWeights = [
  { name: 'Thin', value: 0.0025 },
  { name: 'Medium', value: 0.005 },
  { name: 'Thick', value: 0.01 },
] as const;

/** A new label's size, as on the web. Thicker lines make bigger labels. */
export function labelSize(strokeWidth: number): number {
  return strokeWidth >= 0.01 ? 0.055 : strokeWidth <= 0.0025 ? 0.03 : 0.04;
}

/** Text on a filled label: dark on the light inks, white on the rest. */
export function labelTextColor(color: string): string {
  return ['#ffffff', '#facc15'].includes(color.toLowerCase()) ? '#111827' : '#ffffff';
}

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** Measures a label's width as a share of the photo's width. The screen passes Skia's font. */
export type MeasureLabel = (item: TextAnnotation) => number;

/** A rough width for when no font is at hand: about half the size per character. */
export const roughLabelWidth: MeasureLabel = (item) =>
  Math.max(...item.text.split('\n').map((line) => line.length), 1) * item.font_size * 0.55;

export type Bounds = { x: number; y: number; width: number; height: number };

/**
 * The box a mark covers. `aspect` is the photo's height over its width, needed for
 * labels: their size is a share of the width but their lines stack down the height.
 */
export function annotationBounds(
  item: Annotation,
  aspect: number,
  measure: MeasureLabel = roughLabelWidth,
): Bounds {
  if (item.type === 'pen' || item.type === 'arrow') {
    const xs = item.points.filter((_, index) => index % 2 === 0);
    const ys = item.points.filter((_, index) => index % 2 === 1);
    const x = Math.min(...xs);
    const y = Math.min(...ys);

    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
  }

  if (item.type === 'text') {
    const lines = item.text.split('\n').length;
    const pad = item.filled ? item.font_size * 0.35 : 0;

    return {
      x: item.x - pad,
      y: item.y - pad / aspect,
      width: measure(item) + pad * 2,
      height: (item.font_size * 1.2 * lines + pad * 2) / aspect,
    };
  }

  return { x: item.x, y: item.y, width: item.width, height: item.height };
}

/** Move a whole mark, keeping all of it on the photo. */
export function moveAnnotation(item: Annotation, dx: number, dy: number): Annotation {
  if (item.type === 'pen' || item.type === 'arrow') {
    const xs = item.points.filter((_, index) => index % 2 === 0);
    const ys = item.points.filter((_, index) => index % 2 === 1);
    const moveX = clamp(dx, -Math.min(...xs), 1 - Math.max(...xs));
    const moveY = clamp(dy, -Math.min(...ys), 1 - Math.max(...ys));

    return {
      ...item,
      points: item.points.map((point, index) => point + (index % 2 === 0 ? moveX : moveY)),
    };
  }

  if (item.type === 'text') {
    return { ...item, x: clamp(item.x + dx), y: clamp(item.y + dy) };
  }

  return {
    ...item,
    x: clamp(item.x + dx, 0, 1 - item.width),
    y: clamp(item.y + dy, 0, 1 - item.height),
  };
}

/**
 * The handles a selected mark shows. An arrow is re-aimed by its two ends; a box,
 * circle or drawing is resized by its corners; a label grows from its bottom right.
 */
export type Handle = 'start' | 'end' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export function handlesFor(item: Annotation): Handle[] {
  if (item.type === 'arrow') return ['start', 'end'];
  if (item.type === 'text') return ['bottom-right'];

  return ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
}

/** Where a handle sits on the photo. */
export function handlePosition(
  item: Annotation,
  handle: Handle,
  aspect: number,
  measure: MeasureLabel = roughLabelWidth,
): { x: number; y: number } {
  if (item.type === 'arrow' && (handle === 'start' || handle === 'end')) {
    const at = handle === 'start' ? 0 : 2;

    return { x: item.points[at], y: item.points[at + 1] };
  }
  const box = annotationBounds(item, aspect, measure);

  return {
    x: handle.endsWith('left') ? box.x : box.x + box.width,
    y: handle.startsWith('top') ? box.y : box.y + box.height,
  };
}

/** Drag one handle to a point on the photo. */
export function dragHandle(
  item: Annotation,
  handle: Handle,
  point: { x: number; y: number },
  aspect: number,
  measure: MeasureLabel = roughLabelWidth,
): Annotation {
  const x = clamp(point.x);
  const y = clamp(point.y);

  if (item.type === 'arrow') {
    const points = [...item.points];
    const at = handle === 'start' ? 0 : 2;
    points[at] = x;
    points[at + 1] = y;

    return { ...item, points };
  }

  const box = annotationBounds(item, aspect, measure);
  // The corner across from the handle stays put.
  const fixedX = handle.endsWith('left') ? box.x + box.width : box.x;
  const fixedY = handle.startsWith('top') ? box.y + box.height : box.y;

  if (item.type === 'text') {
    const scale = Math.max(0.2, (x - box.x) / Math.max(box.width, 0.0001));

    return { ...item, font_size: clamp(item.font_size * scale, 0.005, 0.15) };
  }

  const next = {
    x: Math.min(x, fixedX),
    y: Math.min(y, fixedY),
    width: Math.max(Math.abs(x - fixedX), annotationLimits.minimumShapeDimension),
    height: Math.max(Math.abs(y - fixedY), annotationLimits.minimumShapeDimension),
  };

  if (item.type === 'pen') {
    // A drawing scales into the new box.
    const scaleX = box.width > 0 ? next.width / box.width : 1;
    const scaleY = box.height > 0 ? next.height / box.height : 1;

    return {
      ...item,
      points: item.points.map((point, index) =>
        index % 2 === 0
          ? clamp(next.x + (point - box.x) * scaleX)
          : clamp(next.y + (point - box.y) * scaleY),
      ),
    };
  }

  return {
    ...item,
    ...next,
    width: Math.min(next.width, 1 - next.x),
    height: Math.min(next.height, 1 - next.y),
  };
}

/** The topmost mark under a touch, if any. `slop` is how far off a touch may land, as a share of the width. */
export function annotationAt(
  items: Annotation[],
  point: { x: number; y: number },
  aspect: number,
  slop: number,
  measure: MeasureLabel = roughLabelWidth,
): Annotation | undefined {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    const item = items[index];
    const reach = slop + item.stroke_width / 2;

    if (item.type === 'pen' || item.type === 'arrow') {
      for (let at = 0; at + 3 < item.points.length; at += 2) {
        const distance = segmentDistance(
          point,
          { x: item.points[at], y: item.points[at + 1] },
          { x: item.points[at + 2], y: item.points[at + 3] },
          aspect,
        );
        if (distance <= reach) return item;
      }
      continue;
    }

    const box = annotationBounds(item, aspect, measure);
    const inside =
      point.x >= box.x - reach &&
      point.x <= box.x + box.width + reach &&
      point.y >= box.y - reach / aspect &&
      point.y <= box.y + box.height + reach / aspect;

    if (!inside) continue;
    if (item.type === 'text') return item;

    // Boxes and circles are picked by their outline, so marks drawn inside them stay reachable.
    const nearX = Math.min(Math.abs(point.x - box.x), Math.abs(point.x - box.x - box.width));
    const nearY = Math.min(Math.abs(point.y - box.y), Math.abs(point.y - box.y - box.height));
    if (item.type === 'rectangle' && (nearX <= reach || nearY * aspect <= reach)) return item;
    if (item.type === 'circle') {
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      const along = Math.hypot((point.x - cx) / (box.width / 2), (point.y - cy) / (box.height / 2));
      if (Math.abs(along - 1) * Math.min(box.width, box.height * aspect) <= reach * 2) return item;
    }
  }

  return undefined;
}

/** Distance from a point to a line segment, measured in shares of the photo's width. */
function segmentDistance(
  point: { x: number; y: number },
  from: { x: number; y: number },
  to: { x: number; y: number },
  aspect: number,
): number {
  const px = point.x;
  const py = point.y * aspect;
  const ax = from.x;
  const ay = from.y * aspect;
  const bx = to.x;
  const by = to.y * aspect;
  const length = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = length === 0 ? 0 : clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / length);

  return Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay)));
}

/** A copy of a mark, a little down and to the right, kept on the photo. */
export function copyAnnotation(item: Annotation, id: string): Annotation {
  return { ...moveAnnotation(item, 0.03, 0.03), id };
}

/**
 * Keep a finger's path light enough to save: drop points closer than `spacing` to the
 * last one kept, and stop at the coordinate limit. Always keeps the first and last point.
 */
export function thinPath(points: number[], spacing = 0.002): number[] {
  if (points.length <= 4) return points;
  const kept = [points[0], points[1]];

  for (let index = 2; index < points.length - 2; index += 2) {
    const lastX = kept[kept.length - 2];
    const lastY = kept[kept.length - 1];
    if (Math.hypot(points[index] - lastX, points[index + 1] - lastY) >= spacing) {
      kept.push(points[index], points[index + 1]);
    }
  }
  kept.push(points[points.length - 2], points[points.length - 1]);

  return kept.length > annotationLimits.maximumStrokeCoordinates
    ? thinPath(points, spacing * 2)
    : kept;
}

/**
 * Whether a finished mark is worth keeping: a tap with the arrow or box tool makes
 * nothing, and an empty label is dropped.
 */
export function isUsable(item: Annotation): boolean {
  if (item.type === 'text') return item.text.trim() !== '';
  if (item.type === 'pen') return item.points.length >= 4;
  if (item.type === 'arrow') {
    return Math.hypot(item.points[2] - item.points[0], item.points[3] - item.points[1]) > 0.01;
  }

  return item.width > 0.01 || item.height > 0.01;
}
