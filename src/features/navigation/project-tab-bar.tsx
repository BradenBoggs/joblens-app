import { usePathname, useRouter } from 'expo-router';
import { type ComponentProps } from 'react';

import { BottomBar, BottomBarAction, BottomBarItem } from '@/components/shell/bottom-bar';
import { useChatUnread, useHasChat } from '@/features/chat/use-project-chat';

type Section = {
  /** The section's route. Media is the section a project opens on. */
  pathname:
    | '/projects/[projectId]'
    | '/projects/[projectId]/checklists'
    | '/projects/[projectId]/chat'
    | '/projects/[projectId]/collections'
    | '/projects/[projectId]/more';
  label: string;
  icon: ComponentProps<typeof BottomBarItem>['icon'];
};

const media: Section = {
  pathname: '/projects/[projectId]',
  label: 'Media',
  icon: 'images',
};
const checklists: Section = {
  pathname: '/projects/[projectId]/checklists',
  label: 'Checklists',
  icon: 'square-check-big',
};
const chat: Section = {
  pathname: '/projects/[projectId]/chat',
  label: 'Chat',
  icon: 'message-circle',
};
// Shown in Chat's place when the workspace's plan has no chat.
const collections: Section = {
  pathname: '/projects/[projectId]/collections',
  label: 'Collections',
  icon: 'folders',
};
const more: Section = {
  pathname: '/projects/[projectId]/more',
  label: 'More',
  icon: 'ellipsis',
};

/** The section of a project that an address (from `usePathname`) shows; Media when none matches. */
export function projectSectionAt(pathname: string, projectId: string): Section['pathname'] {
  const sections = [checklists, chat, more];

  return (
    sections.find((section) => pathname === section.pathname.replace('[projectId]', projectId))
      ?.pathname ?? media.pathname
  );
}

/**
 * The bottom bar inside a project: Media, Checklists, the camera, Chat and
 * More. The camera is the one orange button and opens over both bars. Chat has
 * a dot for unread messages; without chat on the plan, Collections takes its place.
 */
export function ProjectTabBar({ projectId }: { projectId: string }) {
  const router = useRouter();
  const current = projectSectionAt(usePathname(), projectId);
  const hasChat = useHasChat();
  const unread = useChatUnread(projectId);

  const item = (section: Section) => (
    <BottomBarItem
      key={section.label}
      icon={section.icon}
      label={section.label}
      active={current === section.pathname}
      dot={section === chat && unread && current !== chat.pathname}
      onPress={() => router.navigate({ pathname: section.pathname, params: { projectId } })}
    />
  );

  return (
    <BottomBar>
      {item(media)}
      {item(checklists)}
      <BottomBarAction
        icon="camera"
        label="Take photos"
        onPress={() =>
          router.navigate({ pathname: '/projects/[projectId]/camera', params: { projectId } })
        }
      />
      {item(hasChat ? chat : collections)}
      {item(more)}
    </BottomBar>
  );
}
