import { useLocalSearchParams } from 'expo-router';

import { ChecklistMenuSheet } from '@/features/checklists/checklist-sheets';

export default function ChecklistMenuRoute() {
  const { projectId, checklistId } = useLocalSearchParams<{
    projectId: string;
    checklistId: string;
  }>();

  return <ChecklistMenuSheet projectId={projectId} checklistId={checklistId} />;
}
