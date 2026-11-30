import { useLocalSearchParams } from 'expo-router';

import { ProjectCollectionsScreen } from '@/features/collections/project-collections-screen';

export default function ProjectCollectionsRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();

  return <ProjectCollectionsScreen projectId={projectId} />;
}
