import { useRouter } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing } from '@/theme/tokens';

import { TopBar, TopBarButton, TopBarTitle } from './top-bar';

type ModalTopBarProps = {
  title: string;
  subtitle?: string | null;
  /** The one action on the right, such as Save or Add 2. */
  confirmLabel: string;
  onConfirm: () => void;
  confirmDisabled?: boolean;
  /** Replaces the default close, for a page that must confirm before leaving. */
  onClose?: () => void;
};

/** Figma "App/Top bar", Type=Modal: close on the left, the title, and one text action on the right. */
export function ModalTopBar({
  title,
  subtitle,
  confirmLabel,
  onConfirm,
  confirmDisabled = false,
  onClose,
}: ModalTopBarProps) {
  const router = useRouter();

  return (
    <TopBar
      left={<TopBarButton icon="x" label="Close" onPress={onClose ?? (() => router.back())} />}
      center={<TopBarTitle title={title} subtitle={subtitle} />}
      right={
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: confirmDisabled }}
          disabled={confirmDisabled}
          hitSlop={8}
          onPress={onConfirm}
          style={styles.confirm}
        >
          <AppText variant="label" style={[styles.label, confirmDisabled && styles.disabled]}>
            {confirmLabel}
          </AppText>
        </Pressable>
      }
    />
  );
}

const styles = StyleSheet.create({
  confirm: {
    minHeight: layout.touchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  label: { color: colors.infoText },
  disabled: { color: colors.placeholder },
});
