import * as Crypto from 'expo-crypto';

import { localId } from '@/features/sync/change-plan';
import { queueChange, registerChangeHandler } from '@/features/sync/changes';
import { projectKey } from '@/features/sync/use-project-query';
import { queryClient } from '@/lib/query-client';

import { collectionsKey, type MediaCollection } from './collections';

/**
 * Make a collection on this phone; it shows at once (see `pending-collections.ts`)
 * and is created on JobLens when there is signal. Returns its phone id.
 */
export async function createCollection(projectId: string, name: string): Promise<string> {
  const creationKey = Crypto.randomUUID();
  const phoneId = localId(creationKey);

  await queueChange('create_collection', projectId, {
    local_id: phoneId,
    idempotency_key: creationKey,
    name,
  });

  return phoneId;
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

/** Tell the change queue what the Collections feature does when its changes are sent. */
export function registerCollectionChanges(): void {
  registerChangeHandler('create_collection', {
    // JobLens created a collection made on this phone: the saved list takes the server's copy.
    async sent(change, response) {
      const { data } = response as { data: MediaCollection };
      queryClient.setQueryData<MediaCollection[]>(collectionsKey(change.project_id), (list) =>
        list ? [...list.filter((item) => item.public_id !== data.public_id), data] : list,
      );
      void queryClient.invalidateQueries({ queryKey: projectKey(change.project_id, 'details') });

      return { phoneId: change.payload.local_id, publicId: data.public_id };
    },
  });
  registerChangeHandler('organize_media', {
    // Photos were added: the collections' counts, covers and photos are downloaded again.
    async sent(change) {
      await queryClient.invalidateQueries({ queryKey: collectionsKey(change.project_id) });
    },
  });
}
