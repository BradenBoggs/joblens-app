import { useLocalSearchParams } from 'expo-router';

import { ChecklistScreen } from '@/features/checklists/checklist-screen';
import { ProjectProvider } from '@/features/projects/project-context';

export default function ChecklistRoute() {
  const { projectId, checklistId } = useLocalSearchParams<{
    projectId: string;
    checklistId: string;
  }>();

  return (
    <ProjectProvider projectId={projectId}>
      <ChecklistScreen checklistId={checklistId} />
    </ProjectProvider>
  );
}
