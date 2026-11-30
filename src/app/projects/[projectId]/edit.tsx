import { useLocalSearchParams } from 'expo-router';

import { EditProjectScreen } from '@/features/projects/edit-project-screen';

export default function EditProjectRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();

  return <EditProjectScreen projectId={projectId} />;
}
