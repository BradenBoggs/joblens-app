import { drawAsImage, Group, Image, ImageFormat, type SkImage } from '@shopify/react-native-skia';

import type { Annotation } from './annotations';
import { MarkupMarks } from './markup-marks';

/** The same longest side as the web's saved picture and the gallery preview. */
const MAXIMUM_EDGE = 1600;

/**
 * Draw the marks into the clean photo and return the PNG JobLens shows as the
 * marked-up photo. Drawn on the phone, like the web draws it in the browser:
 * the server never opens the photo.
 */
export async function drawMarkupPicture(
  photo: SkImage,
  annotations: Annotation[],
): Promise<Uint8Array> {
  const scale = Math.min(1, MAXIMUM_EDGE / photo.width(), MAXIMUM_EDGE / photo.height());
  const width = Math.max(1, Math.round(photo.width() * scale));
  const height = Math.max(1, Math.round(photo.height() * scale));
  const picture = await drawAsImage(
    <Group>
      <Image image={photo} x={0} y={0} width={width} height={height} fit="fill" />
      <MarkupMarks annotations={annotations} width={width} height={height} />
    </Group>,
    { width, height },
  );
  if (!picture) throw new Error('The marked-up photo could not be drawn.');

  return picture.encodeToBytes(ImageFormat.PNG);
}
