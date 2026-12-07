import { useLocalSearchParams } from 'expo-router';

import { NewChecklistSheet } from '@/features/checklists/checklist-sheets';

export default function NewChecklistRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();

  return <NewChecklistSheet projectId={projectId} />;
}
