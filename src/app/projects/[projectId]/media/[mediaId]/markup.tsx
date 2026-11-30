import { useLocalSearchParams } from 'expo-router';

import { MarkupPlaceholderScreen } from '@/features/media/markup-placeholder-screen';

export default function MarkupRoute() {
  const { projectId, mediaId, collection } = useLocalSearchParams<{
    projectId: string;
    mediaId: string;
    collection?: string;
  }>();

  return (
    <MarkupPlaceholderScreen projectId={projectId} mediaId={mediaId} collectionId={collection} />
  );
}
