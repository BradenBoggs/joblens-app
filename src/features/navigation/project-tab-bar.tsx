import { usePathname, useRouter } from 'expo-router';
import { type ComponentProps } from 'react';

import { BottomBar, BottomBarAction, BottomBarItem } from '@/components/shell/bottom-bar';

type Section = {
  /** The section's route. Media is the section a project opens on. */
  pathname:
    | '/projects/[projectId]'
    | '/projects/[projectId]/checklists'
    | '/projects/[projectId]/chat'
    | '/projects/[projectId]/more';
  label: string;
  icon: ComponentProps<typeof BottomBarItem>['icon'];
  activeIcon: ComponentProps<typeof BottomBarItem>['icon'];
};

const media: Section = {
  pathname: '/projects/[projectId]',
  label: 'Media',
  icon: 'images-outline',
  activeIcon: 'images',
};
const checklists: Section = {
  pathname: '/projects/[projectId]/checklists',
  label: 'Checklists',
  icon: 'checkbox-outline',
  activeIcon: 'checkbox',
};
const chat: Section = {
  pathname: '/projects/[projectId]/chat',
  label: 'Chat',
  icon: 'chatbubble-outline',
  activeIcon: 'chatbubble',
};
const more: Section = {
  pathname: '/projects/[projectId]/more',
  label: 'More',
  icon: 'ellipsis-horizontal',
  activeIcon: 'ellipsis-horizontal',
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
 * More. The camera is the one orange button and opens over both bars.
 */
export function ProjectTabBar({ projectId }: { projectId: string }) {
  const router = useRouter();
  const current = projectSectionAt(usePathname(), projectId);

  const item = (section: Section) => (
    <BottomBarItem
      key={section.label}
      icon={section.icon}
      activeIcon={section.activeIcon}
      label={section.label}
      active={current === section.pathname}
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
      {item(chat)}
      {item(more)}
    </BottomBar>
  );
}
