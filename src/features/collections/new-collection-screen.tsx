import { useRouter } from 'expo-router';
import { useMemo } from 'react';

import { useToast } from '@/components/toast';
import { useConnection } from '@/features/connection/connection-provider';

import { addToCollection, createCollection } from './collection-changes';
import { NewCollectionForm, SheetContent } from './collection-sheets';
import { useCollections } from './use-collections';

/**
 * New collection, as a sheet. With `mediaIds` (from Add to collection) the
 * picked photos go into the new collection.
 */
export function NewCollectionScreen({
  projectId,
  mediaIds = [],
}: {
  projectId: string;
  mediaIds?: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { collections } = useCollections(projectId);
  const existingNames = useMemo(
    () => (collections ?? []).map((collection) => collection.name),
    [collections],
  );
  const photos = `${mediaIds.length} ${mediaIds.length === 1 ? 'photo' : 'photos'}`;

  const create = async (name: string) => {
    const public_id = await createCollection(projectId, name);
    if (mediaIds.length > 0) await addToCollection(projectId, mediaIds, { public_id, name });
    router.back();
    toast({
      title: mediaIds.length > 0 ? `Added ${photos} to ${name}.` : `Collection ${name} created.`,
      message: offline ? 'It syncs when you have signal.' : undefined,
      offline,
    });
  };

  return (
    <SheetContent title={mediaIds.length > 0 ? `New collection for ${photos}` : 'New collection'}>
      <NewCollectionForm existingNames={existingNames} onCreate={(name) => void create(name)} />
    </SheetContent>
  );
}
