import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import * as Sharing from 'expo-sharing';

import type { MediaItem } from './project-media';

/** Saving was refused in Settings, so asking again shows nothing. */
export class PhotosAccessDenied extends Error {}

/** The full file for Save to Photos and Share, falling back to the large preview. */
export function fileUrl(item: MediaItem): string | null {
  return item.current_url ?? item.preview_url ?? null;
}

/**
 * Downloads the file into the cache once per photo, named by its id so the
 * system share sheet and Photos see the right type.
 */
async function downloadMedia(item: MediaItem): Promise<File> {
  const url = fileUrl(item);
  if (!url) throw new Error('This photo has no file yet.');

  const folder = new Directory(Paths.cache, 'viewer');
  if (!folder.exists) folder.create({ intermediates: true });
  const extension = item.filename.includes('.') ? item.filename.split('.').pop() : null;
  const file = new File(
    folder,
    `${item.public_id}.${extension ?? (item.kind === 'video' ? 'mp4' : 'jpg')}`,
  );
  if (file.exists && file.size > 0) return file;

  return File.downloadFileAsync(url, file, { idempotent: true });
}

/** Adds the photo or video to the phone's Photos. Asks only for permission to add, never to read. */
export async function saveToPhotos(item: MediaItem): Promise<void> {
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) throw new PhotosAccessDenied();

  const file = await downloadMedia(item);
  await MediaLibrary.Asset.create(file.uri);
}

/** Opens the system share sheet with the file itself. */
export async function shareMedia(item: MediaItem): Promise<void> {
  const file = await downloadMedia(item);
  await Sharing.shareAsync(file.uri, {
    dialogTitle: item.kind === 'video' ? 'Share video' : 'Share photo',
  });
}
