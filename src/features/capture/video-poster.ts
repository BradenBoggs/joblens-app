import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { createVideoPlayer } from 'expo-video';

/** The still frame's longest side, the same as the web's poster. */
const POSTER_EDGE = 1600;

export type VideoStill = { posterUri: string | null; durationMs: number | null };

/**
 * Make a video's still frame (one second in, or the middle of a shorter clip) as a JPEG
 * beside the video, and read its length. expo-video grabs the frame and
 * expo-image-manipulator saves it, both on the phone, so the server never opens video.
 * Resolves with nulls when the phone can't read the video; it then keeps the play placeholder.
 */
export async function makeVideoStill(
  video: File,
  knownDurationMs?: number | null,
): Promise<VideoStill> {
  const player = createVideoPlayer(video.uri);

  try {
    const durationMs = knownDurationMs ?? (await readDurationMs(player));
    const second = durationMs ? Math.min(1, durationMs / 2000) : 0;
    const [frame] = await player.generateThumbnailsAsync(second, {
      maxWidth: POSTER_EDGE,
      maxHeight: POSTER_EDGE,
    });
    if (!frame) return { posterUri: null, durationMs };

    const image = await ImageManipulator.manipulate(frame).renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
    const poster = new File(video.parentDirectory, `${video.name}.poster.jpg`);
    await new File(saved.uri).move(poster);

    return { posterUri: poster.uri, durationMs };
  } catch {
    return { posterUri: null, durationMs: knownDurationMs ?? null };
  } finally {
    player.release();
  }
}

/** The player knows the length once it has loaded the file. */
function readDurationMs(player: ReturnType<typeof createVideoPlayer>): Promise<number | null> {
  if (player.status === 'readyToPlay') {
    return Promise.resolve(Math.round(player.duration * 1000));
  }

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      subscription.remove();
      resolve(null);
    }, 5000);
    const subscription = player.addListener('statusChange', ({ status }) => {
      if (status !== 'readyToPlay' && status !== 'error') return;
      clearTimeout(timer);
      subscription.remove();
      resolve(status === 'readyToPlay' ? Math.round(player.duration * 1000) : null);
    });
  });
}
