import { usePathname, useRouter } from 'expo-router';
import { type ComponentProps } from 'react';

import { BottomBar, BottomBarAction, BottomBarItem } from '@/components/shell/bottom-bar';

type Section = {
  /** The section's route. Media is the section a project opens on. */
  pathname:
    | '/projects/[projectId]'
    | '/projects/[projectId]/checklists'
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
  icon: 'clipboard-check',
};
const collections: Section = {
  pathname: '/projects/[projectId]/collections',
  label: 'Collections',
  icon: 'folder',
};
const more: Section = {
  pathname: '/projects/[projectId]/more',
  label: 'More',
  icon: 'ellipsis',
};

/** The section of a project that an address (from `usePathname`) shows; Media when none matches. */
export function projectSectionAt(pathname: string, projectId: string): Section['pathname'] {
  const sections = [collections, checklists, more];

  return (
    sections.find((section) => {
      const address = section.pathname.replace('[projectId]', projectId);

      // A page inside a section, such as one checklist, keeps its section's tab.
      return pathname === address || pathname.startsWith(`${address}/`);
    })?.pathname ?? media.pathname
  );
}

/**
 * The bottom bar inside a project: Media, Collections, the camera, Checklists
 * and More. The camera is the one orange button and opens over both bars. Chat
 * isn't here: it opens full screen from the project's top bar.
 */
export function ProjectTabBar({ projectId }: { projectId: string }) {
  const router = useRouter();
  const current = projectSectionAt(usePathname(), projectId);

  const item = (section: Section) => (
    <BottomBarItem
      key={section.label}
      icon={section.icon}
      label={section.label}
      active={current === section.pathname}
      onPress={() => router.navigate({ pathname: section.pathname, params: { projectId } })}
    />
  );

  return (
    <BottomBar>
      {item(media)}
      {item(collections)}
      <BottomBarAction
        icon="camera"
        label="Take photos"
        onPress={() =>
          router.navigate({ pathname: '/projects/[projectId]/camera', params: { projectId } })
        }
      />
      {item(checklists)}
      {item(more)}
    </BottomBar>
  );
}
