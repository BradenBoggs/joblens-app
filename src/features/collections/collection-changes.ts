import * as Crypto from 'expo-crypto';

import { localId } from '@/features/sync/change-plan';
import { queueChange } from '@/features/sync/changes';

import { saveLocalCollection } from './collection-cache';
import type { MediaCollection } from './collections';

/** Make a collection on this phone; it shows at once and is created on JobLens when there is signal. */
export async function createCollection(projectId: string, name: string): Promise<MediaCollection> {
  const creationKey = Crypto.randomUUID();
  const now = new Date().toISOString();
  const collection: MediaCollection = {
    public_id: localId(creationKey),
    name,
    description: null,
    is_shared: false,
    media_count: 0,
    created_at: now,
    updated_at: now,
    cover_urls: [],
    waiting: true,
  };

  await saveLocalCollection(projectId, collection);
  await queueChange('create_collection', projectId, {
    local_id: collection.public_id,
    idempotency_key: creationKey,
    name,
  });

  return collection;
}

type AddListener = () => void;
const addListeners = new Set<AddListener>();

/** Called after photos are queued for a collection, so Media can leave select mode. */
export function subscribeToCollectionAdds(listener: AddListener): () => void {
  addListeners.add(listener);

  return () => {
    addListeners.delete(listener);
  };
}

/** The server takes up to 100 photos per request. */
const BATCH = 100;

/** Queue adding photos JobLens already has to a collection. Adding a photo twice changes nothing. */
export async function addToCollection(
  projectId: string,
  mediaIds: string[],
  collection: Pick<MediaCollection, 'public_id' | 'name'>,
): Promise<void> {
  for (let index = 0; index < mediaIds.length; index += BATCH) {
    await queueChange('organize_media', projectId, {
      media: mediaIds.slice(index, index + BATCH),
      collections_add: [collection.public_id],
      collection_name: collection.name,
    });
  }
  addListeners.forEach((listener) => listener());
}
