import { useLocalSearchParams } from 'expo-router';

import { AddToCollectionScreen } from '@/features/collections/add-to-collection-screen';

export default function AddToCollectionRoute() {
  const { projectId, media } = useLocalSearchParams<{ projectId: string; media: string }>();

  return <AddToCollectionScreen projectId={projectId} mediaIds={media ? media.split(',') : []} />;
}
