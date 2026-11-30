import { useLocalSearchParams } from 'expo-router';

import { ProjectChatScreen } from '@/features/chat/project-chat-screen';
import { ProjectProvider } from '@/features/projects/project-context';

/** Chat opens over the project, full screen with no project bar, from the chat button in the top bar. */
export default function ProjectChatRoute() {
  const { projectId } = useLocalSearchParams<{ projectId: string }>();

  return (
    <ProjectProvider projectId={projectId}>
      <ProjectChatScreen />
    </ProjectProvider>
  );
}
