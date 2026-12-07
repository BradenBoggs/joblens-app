import { useLocalSearchParams } from 'expo-router';

import { SaveTemplateSheet } from '@/features/checklists/checklist-sheets';

export default function SaveTemplateRoute() {
  const { projectId, checklistId } = useLocalSearchParams<{
    projectId: string;
    checklistId: string;
  }>();

  return <SaveTemplateSheet projectId={projectId} checklistId={checklistId} />;
}
