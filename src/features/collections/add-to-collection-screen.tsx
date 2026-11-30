import { useRouter } from 'expo-router';

import { useToast } from '@/components/toast';
import { useConnection } from '@/features/connection/connection-provider';

import { addToCollection } from './collection-changes';
import { CollectionPicker, SheetContent } from './collection-sheets';
import type { MediaCollection } from './collections';
import { useCollections } from './use-collections';

/** Add to collection, as a sheet: pick one of the project's collections, or make a new one. */
export function AddToCollectionScreen({
  projectId,
  mediaIds,
}: {
  projectId: string;
  mediaIds: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { collections } = useCollections(projectId);
  const photos = `${mediaIds.length} ${mediaIds.length === 1 ? 'photo' : 'photos'}`;

  const pick = async (collection: MediaCollection) => {
    await addToCollection(projectId, mediaIds, collection);
    router.back();
    toast({
      title: `Added ${photos} to ${collection.name}.`,
      message: offline ? 'It syncs when you have signal.' : undefined,
      offline,
    });
  };

  return (
    <SheetContent title={`Add ${photos} to`}>
      <CollectionPicker
        collections={collections}
        onPick={(collection) => void pick(collection)}
        // The name field replaces this sheet, so two sheets never stack.
        onNew={() =>
          router.replace({
            pathname: '/projects/[projectId]/collections/new',
            params: { projectId, media: mediaIds.join(',') },
          })
        }
      />
    </SheetContent>
  );
}
