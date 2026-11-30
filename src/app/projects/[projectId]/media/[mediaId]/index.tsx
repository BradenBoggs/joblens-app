import { useLocalSearchParams } from 'expo-router';

import { MediaViewerScreen } from '@/features/media/media-viewer-screen';

export default function MediaViewerRoute() {
  const { projectId, mediaId, collection } = useLocalSearchParams<{
    projectId: string;
    mediaId: string;
    collection?: string;
  }>();

  return <MediaViewerScreen projectId={projectId} mediaId={mediaId} collectionId={collection} />;
}
