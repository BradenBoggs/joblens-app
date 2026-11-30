import { useLocalSearchParams } from 'expo-router';

import { MediaDetailsSheet } from '@/features/media/media-details-sheet';

export default function MediaDetailsRoute() {
  const { projectId, mediaId, collection } = useLocalSearchParams<{
    projectId: string;
    mediaId: string;
    collection?: string;
  }>();

  return <MediaDetailsSheet projectId={projectId} mediaId={mediaId} collectionId={collection} />;
}
