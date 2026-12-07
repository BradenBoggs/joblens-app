import {
  Group,
  matchFont,
  Oval,
  Path,
  Rect,
  RoundedRect,
  Skia,
  type SkFont,
  Text,
} from '@shopify/react-native-skia';
import { Platform } from 'react-native';

import {
  type Annotation,
  labelTextColor,
  type MeasureLabel,
  type TextAnnotation,
} from './annotations';

const fonts = new Map<number, SkFont>();

/** The label font at a size in pixels, bold like the web's labels, from the phone's own fonts. */
export function labelFont(size: number): SkFont {
  const rounded = Math.max(1, Math.round(size * 2) / 2);
  let font = fonts.get(rounded);
  if (!font) {
    font = matchFont({
      fontFamily: Platform.select({ ios: 'Helvetica', default: 'sans-serif' }),
      fontWeight: 'bold',
      fontSize: rounded,
    });
    fonts.set(rounded, font);
  }

  return font;
}

/** Measures labels with the font they are drawn in, for a photo drawn `width` pixels wide. */
export function measureLabelAt(width: number): MeasureLabel {
  return (item: TextAnnotation) => {
    const font = labelFont(item.font_size * width);

    return (
      Math.max(...item.text.split('\n').map((line) => font.measureText(line).width), 1) / width
    );
  };
}

/**
 * Every mark, drawn for a photo `width` by `height` pixels. The editor and the saved
 * picture both draw with this, so what is saved looks like what was on screen. It
 * matches the web editor's drawing (joblens `flatten-markup.ts`).
 */
export function MarkupMarks({
  annotations,
  width,
  height,
}: {
  annotations: Annotation[];
  width: number;
  height: number;
}) {
  return (
    <Group>
      {annotations.map((item) => (
        <Mark key={item.id} item={item} width={width} height={height} />
      ))}
    </Group>
  );
}

function Mark({ item, width, height }: { item: Annotation; width: number; height: number }) {
  const stroke = item.stroke_width * width;

  if (item.type === 'pen' || item.type === 'arrow') {
    const builder = Skia.PathBuilder.Make();
    builder.moveTo(item.points[0] * width, item.points[1] * height);
    for (let index = 2; index < item.points.length; index += 2) {
      builder.lineTo(item.points[index] * width, item.points[index + 1] * height);
    }
    const path = builder.detach();

    if (item.type === 'pen') {
      return (
        <Path
          path={path}
          color={item.color}
          style="stroke"
          strokeWidth={stroke}
          strokeCap="round"
          strokeJoin="round"
        />
      );
    }

    // The head, as on the web: four line widths long and as wide, at the end point.
    const [fromX, fromY, toX, toY] = item.points.map((value, index) =>
      index % 2 === 0 ? value * width : value * height,
    );
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const length = stroke * 4;
    const half = stroke * 2;
    const head = Skia.PathBuilder.Make()
      .moveTo(0, 0)
      .lineTo(-length, half)
      .lineTo(-length, -half)
      .close()
      .detach();

    return (
      <Group>
        <Path
          path={path}
          color={item.color}
          style="stroke"
          strokeWidth={stroke}
          strokeCap="round"
        />
        <Group transform={[{ translateX: toX }, { translateY: toY }, { rotate: angle }]}>
          <Path path={head} color={item.color} />
          <Path
            path={head}
            color={item.color}
            style="stroke"
            strokeWidth={stroke}
            strokeJoin="round"
          />
        </Group>
      </Group>
    );
  }

  if (item.type === 'rectangle') {
    return (
      <Rect
        x={item.x * width}
        y={item.y * height}
        width={item.width * width}
        height={item.height * height}
        color={item.color}
        style="stroke"
        strokeWidth={stroke}
        strokeJoin="miter"
      />
    );
  }

  if (item.type === 'circle') {
    return (
      <Oval
        x={item.x * width}
        y={item.y * height}
        width={item.width * width}
        height={item.height * height}
        color={item.color}
        style="stroke"
        strokeWidth={stroke}
      />
    );
  }

  return <Label item={item} width={width} height={height} />;
}

function Label({ item, width, height }: { item: TextAnnotation; width: number; height: number }) {
  const size = item.font_size * width;
  const font = labelFont(size);
  const lines = item.text.split('\n');
  const x = item.x * width;
  const y = item.y * height;
  const pad = item.filled ? size * 0.35 : 0;
  const textWidth = Math.max(...lines.map((line) => font.measureText(line).width), 1);

  return (
    <Group>
      {item.filled ? (
        <RoundedRect
          x={x - pad}
          y={y - pad}
          width={textWidth + pad * 2}
          height={size * 1.2 * lines.length + pad * 2}
          r={pad * 0.8}
          color={item.color}
        />
      ) : null}
      {lines.map((line, index) => (
        <Text
          key={index}
          x={x}
          // Each line sits in a band 1.2 sizes tall, like the web's middle baseline.
          y={y + size * 1.2 * (index + 0.5) + size * 0.35}
          text={line}
          font={font}
          color={item.filled ? labelTextColor(item.color) : item.color}
        />
      ))}
    </Group>
  );
}
