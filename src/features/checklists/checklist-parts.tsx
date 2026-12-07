import { useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
  SwipeDirection,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { colors, layout, spacing } from '@/theme/tokens';

import type { Checklist, ChecklistItem } from './project-checklists';

/** Done and not applicable both count as answered. */
export function progressOf(checklist: Pick<Checklist, 'counts' | 'items'>) {
  const total = checklist.items.length;
  const done = checklist.counts.completed + checklist.counts.not_applicable;

  return { total, done, fraction: total > 0 ? done / total : 0 };
}

export function ProgressBar({ fraction, complete }: { fraction: number; complete?: boolean }) {
  return (
    <View style={styles.track}>
      <View
        style={[
          styles.fill,
          { width: `${Math.round(fraction * 100)}%` },
          complete && styles.fillComplete,
        ]}
      />
    </View>
  );
}

/** App/Checklist card: one checklist on the project's Checklists tab. */
export function ChecklistCard({
  checklist,
  onPress,
}: {
  checklist: Checklist;
  onPress: () => void;
}) {
  const { total, done, fraction } = progressOf(checklist);
  const complete = total > 0 && done === total;
  const waiting = checklist.items.some((item) => item.waiting);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${checklist.name}, ${done} of ${total} done`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.cardText}>
        <AppText variant="barTitle">{checklist.name}</AppText>
        {checklist.description ? (
          <AppText variant="caption" muted numberOfLines={2}>
            {checklist.description}
          </AppText>
        ) : null}
        {done > 0 ? <ProgressBar fraction={fraction} complete={complete} /> : null}
        <View style={styles.meta}>
          {complete ? (
            <View style={styles.completeBadge}>
              <Icon name="check" size={12} color={colors.successText} />
              <AppText variant="micro" style={styles.completeText}>
                Complete
              </AppText>
            </View>
          ) : (
            <AppText variant="caption" muted>
              {done === 0
                ? `Not started · ${total} ${total === 1 ? 'item' : 'items'}`
                : `${done} of ${total} done`}
            </AppText>
          )}
          {waiting ? <WaitingBadge /> : null}
        </View>
      </View>
      <Icon name="chevron-right" size={18} color={colors.muted} />
    </Pressable>
  );
}

/** The small clock for anything JobLens doesn't have yet. No words, by design. */
export function WaitingBadge({ small = false }: { small?: boolean }) {
  return (
    <View
      style={[styles.waiting, small && styles.waitingSmall]}
      accessible
      accessibilityLabel="Waiting to sync"
    >
      <Icon name="clock" size={small ? 10 : 12} color={colors.brandText} />
    </View>
  );
}

function StateCircle({ item }: { item: ChecklistItem }) {
  if (item.state === 'completed') {
    return (
      <View style={[styles.circle, styles.circleDone]}>
        <Icon name="check" size={18} color={colors.onBrand} strong />
      </View>
    );
  }
  if (item.state === 'not_applicable') {
    return (
      <View style={[styles.circle, styles.circleNa]}>
        <AppText variant="micro" muted style={styles.na}>
          N/A
        </AppText>
      </View>
    );
  }
  const needsPhoto = item.photo_required && item.photo_count === 0;

  return <View style={[styles.circle, needsPhoto && styles.circleDashed]} />;
}

function detailFor(item: ChecklistItem): string | null {
  const when = item.addressed_at
    ? new Date(item.addressed_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : null;
  if (item.state === 'not_applicable') {
    return item.not_applicable_reason
      ? `Not applicable: ${item.not_applicable_reason}`
      : 'Not applicable';
  }
  if (item.state === 'completed') {
    const who = item.waiting ? 'You' : item.addressed_by;
    const parts = [who, item.waiting ? null : when, item.response_note ? 'has a note' : null];

    return parts.filter(Boolean).join(' · ') || null;
  }

  return item.instructions;
}

type RowProps = {
  item: ChecklistItem;
  /** Waiting photos taken on this phone count toward a required photo. */
  localPhotos: number;
  onOpen: () => void;
  onDone: () => void;
  onReopen: () => void;
  onNotApplicable: () => void;
};

/**
 * App/Checklist row. The circle ticks the item at once; the rest of the row opens it.
 * Swipe right for Done, left for Not applicable. A dashed circle means a photo is
 * needed first, so it opens the item instead of ticking it.
 */
export function ChecklistRow({
  item,
  localPhotos,
  onOpen,
  onDone,
  onReopen,
  onNotApplicable,
}: RowProps) {
  const swipeable = useRef<SwipeableMethods>(null);
  const photos = item.photo_count + localPhotos;
  const needsPhoto = item.photo_required && photos === 0;
  const detail = detailFor(item);
  const tick = () => {
    if (item.state !== 'open') onReopen();
    else if (needsPhoto) onOpen();
    else onDone();
  };

  return (
    <ReanimatedSwipeable
      ref={swipeable}
      friction={2}
      leftThreshold={80}
      rightThreshold={80}
      enabled={item.state === 'open'}
      renderLeftActions={() =>
        needsPhoto ? null : (
          <View style={[styles.action, styles.actionDone]}>
            <Icon name="check" size={18} color={colors.onBrand} />
            <AppText variant="label" style={styles.actionText}>
              Done
            </AppText>
          </View>
        )
      }
      renderRightActions={() => (
        <View style={[styles.action, styles.actionNa]}>
          <AppText variant="label">Not applicable</AppText>
        </View>
      )}
      onSwipeableOpen={(direction) => {
        swipeable.current?.close();
        if (direction === SwipeDirection.RIGHT) onDone();
        else onNotApplicable();
      }}
    >
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: item.state !== 'open' }}
          accessibilityLabel={item.title}
          accessibilityHint={needsPhoto ? 'Opens the item to add a photo' : undefined}
          hitSlop={8}
          onPress={tick}
        >
          <StateCircle item={item} />
          {item.waiting ? (
            <View style={styles.circleBadge}>
              <WaitingBadge small />
            </View>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Opens the item"
          onPress={onOpen}
          style={({ pressed }) => [styles.rowBody, pressed && styles.pressed]}
        >
          <View style={styles.rowText}>
            <AppText variant="label" muted={item.state === 'not_applicable'}>
              {item.title}
            </AppText>
            {detail ? (
              <AppText variant="micro" muted numberOfLines={1}>
                {detail}
              </AppText>
            ) : null}
          </View>
          {photos > 0 ? (
            <View style={styles.photoCount} accessibilityLabel={`${photos} photos`}>
              <Icon name="camera" size={14} color={colors.muted} />
              <AppText variant="micro" muted>
                {photos}
              </AppText>
            </View>
          ) : item.photo_required ? (
            <View style={styles.photoCount}>
              <Icon name="camera" size={14} color={colors.infoText} />
              <AppText variant="micro" style={styles.required}>
                Required
              </AppText>
            </View>
          ) : null}
        </Pressable>
      </View>
    </ReanimatedSwipeable>
  );
}

const CIRCLE = 32;

const styles = StyleSheet.create({
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.infoText },
  fillComplete: { backgroundColor: colors.successText },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
    backgroundColor: colors.background,
  },
  pressed: { backgroundColor: colors.surface },
  cardText: { flex: 1, gap: spacing.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  completeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.successSoft,
  },
  completeText: { color: colors.successText, fontWeight: '600' },
  waiting: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brandSoft,
  },
  waitingSmall: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.background,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.background,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  rowBody: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: layout.touchTarget,
  },
  rowText: { flex: 1, gap: 2 },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    borderWidth: 2,
    borderColor: colors.placeholder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleDashed: { borderStyle: 'dashed' },
  circleDone: { backgroundColor: colors.successText, borderColor: colors.successText },
  circleNa: { backgroundColor: colors.surface, borderColor: colors.border },
  na: { fontSize: 10, fontWeight: '600' },
  circleBadge: { position: 'absolute', right: -4, bottom: -4 },
  photoCount: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  required: { color: colors.infoText, fontWeight: '600' },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  actionDone: { backgroundColor: colors.successText },
  actionNa: { backgroundColor: colors.surface, justifyContent: 'flex-end' },
  actionText: { color: colors.onBrand },
});
