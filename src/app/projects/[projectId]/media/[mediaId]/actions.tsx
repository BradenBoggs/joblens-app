import { useLocalSearchParams } from 'expo-router';

import { MediaActionsSheet } from '@/features/media/media-sheets';

export default function MediaActionsRoute() {
  const { projectId, mediaId, collection } = useLocalSearchParams<{
    projectId: string;
    mediaId: string;
    collection?: string;
  }>();

  return <MediaActionsSheet projectId={projectId} mediaId={mediaId} collectionId={collection} />;
}
