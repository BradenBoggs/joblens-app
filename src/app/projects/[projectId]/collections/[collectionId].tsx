import { useLocalSearchParams } from 'expo-router';

import { CollectionScreen } from '@/features/collections/collection-screen';

export default function CollectionRoute() {
  const { projectId, collectionId } = useLocalSearchParams<{
    projectId: string;
    collectionId: string;
  }>();

  return <CollectionScreen projectId={projectId} collectionId={collectionId} />;
}
