import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { defaultShouldDehydrateQuery } from '@tanstack/react-query';
import type { PersistQueryClientOptions } from '@tanstack/react-query-persist-client';
import Storage from 'expo-sqlite/kv-store';

import { OFFLINE_CACHE_MS } from './query-client';

/**
 * Saves downloaded data in the phone's SQLite key-value store (`expo-sqlite/kv-store`,
 * Expo's drop-in for AsyncStorage), so projects, media and collections open with no signal.
 */
export const queryPersister = createAsyncStoragePersister({
  storage: Storage,
  key: 'joblens-query-cache',
});

export const persistOptions: Omit<PersistQueryClientOptions, 'queryClient'> = {
  persister: queryPersister,
  maxAge: OFFLINE_CACHE_MS,
  // Change when a saved response shape changes, so old saved data is dropped instead of misread.
  buster: '1',
  dehydrateOptions: {
    // Queries that read the phone's own database (`meta.persist === false`) are not copied.
    shouldDehydrateQuery: (query) =>
      defaultShouldDehydrateQuery(query) && query.meta?.persist !== false,
  },
};
