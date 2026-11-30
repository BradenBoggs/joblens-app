import { useLocalSearchParams } from 'expo-router';

import { CameraTagsScreen } from '@/features/tags/camera-tags-screen';

export default function CameraTagsRoute() {
  const { projectId, tags } = useLocalSearchParams<{ projectId: string; tags?: string }>();

  return <CameraTagsScreen projectId={projectId} tagIds={tags ? tags.split(',') : []} />;
}
