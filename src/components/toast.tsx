import { Icon } from '@/components/icon';
import {
  createContext,
  type PropsWithChildren,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { colors, layout, spacing } from '@/theme/tokens';

type Toast = {
  /** The bold first words, such as "Needs a connection." */
  title: string;
  message?: string;
  /** Shows the offline icon, for messages about having no signal. */
  offline?: boolean;
  /** One button at the end, such as Change. The toast stays up longer when it has one. */
  action?: { label: string; onPress: () => void };
};

const ToastContext = createContext<(toast: Toast) => void>(() => undefined);

const VISIBLE_MS = 3500;
const VISIBLE_WITH_ACTION_MS = 6000;

/**
 * The App/Toast: a short navy message near the bottom of the screen, for the
 * outcome of a tap ("Added to Walkthrough.") or why it can't happen yet
 * ("Needs a connection."). One shows at a time.
 */
export function ToastProvider({ children }: PropsWithChildren) {
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((next: Toast) => {
    if (timer.current) clearTimeout(timer.current);
    setToast(next);
    timer.current = setTimeout(
      () => setToast(null),
      next.action ? VISIBLE_WITH_ACTION_MS : VISIBLE_MS,
    );
  }, []);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <ToastContext value={show}>
      {children}
      {toast ? (
        <View
          pointerEvents={toast.action ? 'box-none' : 'none'}
          style={[styles.wrap, { bottom: insets.bottom + 96 }]}
          accessibilityLiveRegion="polite"
        >
          <View style={styles.toast}>
            {toast.offline ? <Icon name="cloud-off" size={18} color={colors.onDark} /> : null}
            <AppText variant="caption" style={styles.text}>
              <AppText variant="caption" style={[styles.text, styles.title]}>
                {toast.title}
              </AppText>
              {toast.message ? ` ${toast.message}` : ''}
            </AppText>
            {toast.action ? (
              <Pressable
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => {
                  const { onPress } = toast.action!;
                  setToast(null);
                  onPress();
                }}
                style={styles.action}
              >
                <AppText variant="label" style={styles.text}>
                  {toast.action.label}
                </AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </ToastContext>
  );
}

export function useToast(): (toast: Toast) => void {
  return use(ToastContext);
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.gutter, right: spacing.gutter, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    maxWidth: layout.contentWidth,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: layout.radius,
    backgroundColor: colors.secondary,
    boxShadow: '0px 8px 24px rgba(17, 24, 39, 0.25)',
  },
  text: { flexShrink: 1, color: colors.onDark },
  title: { fontWeight: '600' },
  action: {
    marginLeft: 'auto',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
});
