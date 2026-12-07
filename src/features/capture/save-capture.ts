import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';

import { insertCapture } from '@/features/uploads/captures';
import { runUploadQueue } from '@/features/uploads/upload-queue';

export type CaptureProject = { public_id: string; name: string };

/** Below this much free space we warn before the user takes more photos. */
export const LOW_STORAGE_BYTES = 500 * 1024 * 1024;

function capturesDirectory(): Directory {
  const directory = new Directory(Paths.document, 'captures');
  if (!directory.exists) {
    directory.create({ intermediates: true });
  }

  return directory;
}

/**
 * Move a just-taken photo into the app's own storage and queue it. This never
 * touches the network, so it works the same with or without signal. Resolves
 * with its id on the upload queue and where the photo now is on this phone.
 */
export async function saveCapture(
  temporaryPath: string,
  project: CaptureProject,
  capturedAt: Date,
  tagIds: string[] = [],
  checklistItemId: string | null = null,
): Promise<{ id: string; uri: string }> {
  const id = Crypto.randomUUID();
  const filename = `IMG_${capturedAt
    .toISOString()
    .replace(/[-:.TZ]/g, '')
    .slice(0, 14)}_${id.slice(0, 8)}.jpg`;
  const source = new File(
    temporaryPath.startsWith('file://') ? temporaryPath : `file://${temporaryPath}`,
  );
  const destination = new File(capturesDirectory(), filename);
  await source.move(destination);

  const location = await lastKnownLocation();

  await queueCapture({
    id,
    project,
    file: destination,
    filename,
    contentType: 'image/jpeg',
    capturedAt,
    location,
    source: 'phone_camera',
    tagIds,
    checklistItemId,
  });

  void runUploadQueue();

  return { id, uri: destination.uri };
}

type QueuedPhoto = {
  id: string;
  project: CaptureProject;
  /** The photo, already inside the app's own storage. */
  file: File;
  filename: string;
  contentType: string;
  capturedAt: Date;
  location: Location.LocationObject | null;
  source: 'phone_camera' | 'phone_upload';
  tagIds?: string[];
  /** The chat message the photo was sent in, when it was. */
  chatClientKey?: string;
  /** The checklist item the photo was taken for, when it was. */
  checklistItemId?: string | null;
};

/** Put a photo that is already in the app's storage on the upload queue. */
async function queueCapture(photo: QueuedPhoto): Promise<void> {
  await insertCapture({
    id: photo.id,
    project_public_id: photo.project.public_id,
    project_name: photo.project.name,
    file_uri: photo.file.uri,
    filename: photo.filename,
    content_type: photo.contentType,
    size: photo.file.size,
    captured_at: photo.capturedAt.toISOString(),
    latitude: photo.location?.coords.latitude ?? null,
    longitude: photo.location?.coords.longitude ?? null,
    location_accuracy: photo.location?.coords.accuracy ?? null,
    capture_source: photo.source,
    idempotency_key: Crypto.randomUUID(),
    session_key: null,
    media_public_id: null,
    state: 'waiting',
    attempts: 0,
    next_attempt_at: 0,
    error: null,
    tag_ids: photo.tagIds && photo.tagIds.length > 0 ? JSON.stringify(photo.tagIds) : null,
    chat_client_key: photo.chatClientKey ?? null,
    chat_message_id: null,
    checklist_item_id: photo.checklistItemId ?? null,
  });
}

/** The most photos one visit to the phone's photo picker can add. */
export const LIBRARY_PICK_LIMIT = 50;

/**
 * Open the phone's own photo picker and queue the photos picked, the same way
 * as photos taken here. The picker needs no photo-library permission, and the
 * photos are copied into the app's storage, so they upload later with no signal now.
 * Resolves with how many photos were added (0 when the picker was closed).
 */
export async function addPhotosFromLibrary(project: CaptureProject): Promise<number> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: LIBRARY_PICK_LIMIT,
    orderedSelection: true,
    quality: 1,
    // iPhone hands over the most widely readable form of each photo (JPEG rather than HEIC).
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });

  if (picked.canceled) {
    return 0;
  }

  const added = await queuePickedPhotos(project, picked.assets);
  void runUploadQueue();

  return added;
}

/**
 * Copy photos the phone's picker or camera handed over into the app's storage and
 * queue them. Photos sent in a chat message carry its `client_key`, so they wait
 * for the message and upload into it. Resolves with how many were queued.
 */
export async function queuePickedPhotos(
  project: CaptureProject,
  assets: ImagePicker.ImagePickerAsset[],
  chatClientKey?: string,
): Promise<number> {
  const addedAt = Date.now();
  let added = 0;

  for (const asset of assets) {
    const id = Crypto.randomUUID();
    const source = new File(asset.uri);
    const filename = libraryFilename(asset.fileName, source.extension, id);
    const destination = new File(capturesDirectory(), `${id.slice(0, 8)}_${filename}`);
    await source.copy(destination);

    await queueCapture({
      id,
      project,
      file: destination,
      filename,
      contentType: asset.mimeType ?? 'image/jpeg',
      // Queue order follows the order picked; where and when the photo was taken stays in the file.
      capturedAt: new Date(addedAt + added),
      // Never the phone's position now: JobLens reads where it was taken from the file's own GPS.
      location: null,
      source: 'phone_upload',
      chatClientKey,
    });
    added += 1;
  }

  return added;
}

function libraryFilename(name: string | null | undefined, extension: string, id: string): string {
  const cleaned = name?.replace(/[^\w.\- ]/g, '_').slice(-120);

  return cleaned && cleaned.includes('.') ? cleaned : `IMG_${id.slice(0, 8)}${extension || '.jpg'}`;
}

async function lastKnownLocation(): Promise<Location.LocationObject | null> {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) {
      return null;
    }

    // The last fix from the phone's own location service; this works without signal.
    return await Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000 });
  } catch {
    return null;
  }
}
