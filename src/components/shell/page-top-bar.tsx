import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';

import { TopBar, TopBarButton, TopBarTitle } from './top-bar';

type PageTopBarProps = {
  title: string;
  subtitle?: string | null;
  /** Slot for up to two TopBarButtons on the right. */
  actions?: ReactNode;
  /** Slot under the bar, such as a segmented switch. */
  below?: ReactNode;
  /** Replaces the default back behaviour, for a page that must confirm before leaving. */
  onBack?: () => void;
  /** `start` puts the title next to back, for long names such as a project's. */
  titleAlign?: 'center' | 'start';
};

/** The top bar for any page opened from another: back button, title, actions. */
export function PageTopBar({
  title,
  subtitle,
  actions,
  below,
  onBack,
  titleAlign = 'center',
}: PageTopBarProps) {
  const router = useRouter();
  const goBack = onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')));

  return (
    <TopBar
      left={<TopBarButton icon="chevron-left" label="Back" onPress={goBack} />}
      center={<TopBarTitle title={title} subtitle={subtitle} align={titleAlign} />}
      right={actions}
      below={below}
      align={titleAlign}
    />
  );
}
