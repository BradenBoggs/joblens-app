import Ionicons from '@expo/vector-icons/Ionicons';
import { type Href, useRouter } from 'expo-router';
import { type ComponentProps } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { SkeletonRows } from '@/components/skeleton';
import { useToast } from '@/components/toast';
import { colors, layout, spacing } from '@/theme/tokens';

import { changeProjectStatus } from './project-changes';

import { useCurrentProject } from './project-context';
import { ProjectShell } from './project-shell';

type SectionRow = {
  label: string;
  icon: ComponentProps<typeof Ionicons>['name'];
  count: number;
  /** Where the row goes. Rows for sections the app can't open yet have none. */
  href?: Href;
};

/**
 * A project's More section: how much the project holds, its details (address,
 * customer, description) with Directions and Call, and Edit details and
 * Close project. Sections the app can't open yet show their count without a link.
 */
export function ProjectMoreScreen() {
  const router = useRouter();
  const toast = useToast();
  const { project, projectId, details, pendingUploads, refreshing, notice, refresh } =
    useCurrentProject();

  const params = { projectId };
  const rows: SectionRow[] = details
    ? [
        {
          label: 'Media',
          icon: 'images-outline',
          count: details.counts.media,
          href: { pathname: '/projects/[projectId]', params },
        },
        {
          label: 'Checklists',
          icon: 'checkbox-outline',
          count: details.counts.checklists,
          href: { pathname: '/projects/[projectId]/checklists', params },
        },
        {
          label: 'Collections',
          icon: 'albums-outline',
          count: details.counts.collections,
          href: { pathname: '/projects/[projectId]/collections', params },
        },
        { label: 'Requests', icon: 'mail-outline', count: details.counts.requests },
      ]
    : [];
  const customer = details?.customer_contact;
  const closed = project?.status === 'closed';
  const address = project?.address ?? null;

  const open = (url: string, what: string) =>
    void Linking.openURL(url).catch(() =>
      toast({ title: `${what} couldn't be opened.`, message: 'Check that the app is installed.' }),
    );
  const directions = () => {
    if (!address) return;
    const query = encodeURIComponent(address);
    open(Platform.OS === 'ios' ? `maps:?daddr=${query}` : `geo:0,0?q=${query}`, 'Maps');
  };
  const toggleStatus = () => {
    if (!details) return;
    void changeProjectStatus(projectId, closed ? 'opened' : 'closed').then(() =>
      toast({ title: closed ? 'Project reopened.' : 'Project closed.' }),
    );
  };

  return (
    <ProjectShell section="More" skeleton={<SkeletonRows count={5} icon />} scroll={false}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        {notice ? (
          <AppText variant="caption" muted accessibilityLiveRegion="polite">
            {notice}
          </AppText>
        ) : null}

        {pendingUploads > 0 ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/uploads')}
            style={({ pressed }) => [styles.row, styles.bordered, pressed && styles.pressed]}
          >
            <Ionicons name="cloud-upload-outline" size={22} color={colors.secondary} />
            <AppText variant="label" style={styles.rowLabel}>
              {pendingUploads} {pendingUploads === 1 ? 'photo' : 'photos'} waiting to upload
            </AppText>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </Pressable>
        ) : null}

        <View style={styles.section}>
          <AppText variant="label" muted accessibilityRole="header">
            In this project
          </AppText>
          {details ? (
            <View style={styles.bordered}>
              {rows.map((row, index) => (
                <Pressable
                  key={row.label}
                  accessibilityRole={row.href ? 'button' : 'text'}
                  accessibilityLabel={`${row.label}, ${row.count}`}
                  disabled={!row.href}
                  onPress={() => row.href && router.navigate(row.href)}
                  style={({ pressed }) => [
                    styles.row,
                    index > 0 && styles.divided,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name={row.icon} size={22} color={colors.secondary} />
                  <AppText variant="label" style={styles.rowLabel}>
                    {row.label}
                  </AppText>
                  <AppText muted>{row.count}</AppText>
                  {row.href ? (
                    <Ionicons name="chevron-forward" size={18} color={colors.muted} />
                  ) : (
                    <View style={styles.chevronSpace} />
                  )}
                </Pressable>
              ))}
            </View>
          ) : (
            <SkeletonRows count={4} icon />
          )}
          {details ? (
            <AppText variant="caption" muted>
              Requests open in JobLens on the web for now.
            </AppText>
          ) : null}
        </View>

        <View style={styles.section}>
          <AppText variant="label" muted accessibilityRole="header">
            Details
          </AppText>
          <View style={[styles.bordered, styles.details]}>
            <Detail
              label="Status"
              value={details?.archived_at ? 'Archived' : closed ? 'Closed' : 'Open'}
            />
            <Detail label="Address" value={address} />
            <Detail label="Description" value={details?.description} />
            <Detail label="Created by" value={details?.creator?.name} />
            {address ? (
              <View style={styles.actions}>
                <ActionChip icon="navigate-outline" label="Directions" onPress={directions} />
              </View>
            ) : null}
          </View>
          {details ? (
            <View style={styles.buttons}>
              <Button
                variant="secondary"
                icon="create-outline"
                label="Edit details"
                onPress={() => router.push({ pathname: '/projects/[projectId]/edit', params })}
              />
              <Button
                variant="secondary"
                icon={closed ? 'refresh-outline' : 'checkmark-done-outline'}
                label={closed ? 'Reopen project' : 'Close project'}
                onPress={toggleStatus}
              />
            </View>
          ) : null}
        </View>

        {customer ? (
          <View style={styles.section}>
            <AppText variant="label" muted accessibilityRole="header">
              Customer
            </AppText>
            <View style={[styles.bordered, styles.details]}>
              <Detail label="Name" value={customer.name} />
              <Detail label="Company" value={customer.company_name} />
              <Detail label="Phone" value={customer.phone} />
              <Detail label="Email" value={customer.email} />
              {customer.phone || customer.email ? (
                <View style={styles.actions}>
                  {customer.phone ? (
                    <>
                      <ActionChip
                        icon="call-outline"
                        label="Call"
                        onPress={() => open(`tel:${dialable(customer.phone ?? '')}`, 'Phone')}
                      />
                      <ActionChip
                        icon="chatbubble-ellipses-outline"
                        label="Text"
                        onPress={() => open(`sms:${dialable(customer.phone ?? '')}`, 'Messages')}
                      />
                    </>
                  ) : null}
                  {customer.email ? (
                    <ActionChip
                      icon="mail-outline"
                      label="Email"
                      onPress={() => open(`mailto:${customer.email}`, 'Mail')}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </ProjectShell>
  );
}

/** A small outlined button that hands off to another app on the phone (Maps, Phone, Mail). */
function ActionChip({
  icon,
  label,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={16} color={colors.secondary} />
      <AppText variant="label" style={styles.chipLabel}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Digits and a leading + only, so the dialer gets a number it understands. */
function dialable(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

/** One labelled fact. Hidden when the project has no value for it. */
function Detail({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;

  return (
    <View style={styles.detail}>
      <AppText variant="caption" muted>
        {label}
      </AppText>
      <AppText selectable>{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.xl,
    width: '100%',
    maxWidth: layout.contentWidth,
    alignSelf: 'center',
  },
  section: { gap: spacing.sm },
  bordered: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget + spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surface },
  rowLabel: { flex: 1 },
  chevronSpace: { width: 18 },
  details: { padding: spacing.lg, gap: spacing.md },
  detail: { gap: 2 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  buttons: { gap: spacing.sm, marginTop: spacing.xs },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 36,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
  },
  chipLabel: { color: colors.secondary },
});
