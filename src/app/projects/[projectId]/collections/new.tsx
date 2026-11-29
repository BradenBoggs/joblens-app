import { useLocalSearchParams } from 'expo-router';

import { NewCollectionScreen } from '@/features/collections/new-collection-screen';

export default function NewCollectionRoute() {
  const { projectId, media } = useLocalSearchParams<{ projectId: string; media?: string }>();

  return <NewCollectionScreen projectId={projectId} mediaIds={media ? media.split(',') : []} />;
}
