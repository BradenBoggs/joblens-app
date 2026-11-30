import { useLocalSearchParams } from 'expo-router';

import { TagPhotosScreen } from '@/features/tags/tag-photos-screen';

export default function TagPhotosRoute() {
  const { projectId, media, captures } = useLocalSearchParams<{
    projectId: string;
    media?: string;
    captures?: string;
  }>();

  return (
    <TagPhotosScreen
      projectId={projectId}
      mediaIds={media ? media.split(',') : []}
      captureIds={captures ? captures.split(',') : []}
    />
  );
}
