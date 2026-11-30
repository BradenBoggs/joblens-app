import { useLocalSearchParams } from 'expo-router';

import { DeleteMediaSheet } from '@/features/media/media-sheets';

export default function DeleteMediaRoute() {
  const { projectId, mediaId, collection } = useLocalSearchParams<{
    projectId: string;
    mediaId: string;
    collection?: string;
  }>();

  return <DeleteMediaSheet projectId={projectId} mediaId={mediaId} collectionId={collection} />;
}
