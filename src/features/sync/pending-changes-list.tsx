import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { cachedProjects } from '@/features/projects/project-cache';
import { colors, layout, spacing } from '@/theme/tokens';

import { describeChange, type PendingChange } from './change-plan';
import { discardChange, listChanges, retryChange, subscribeToChanges } from './changes';

/**
 * Changes made on this phone (new projects, edits, collections) that JobLens
 * doesn't have yet, on the Photo uploads page. A change JobLens refused shows
 * why, with Retry and Discard.
 */
export function PendingChangesList() {
  const [changes, setChanges] = useState<PendingChange[]>([]);
  const [projectNames, setProjectNames] = useState<Map<string, string>>(new Map());

  const load = useCallback(() => {
    void listChanges().then(setChanges);
    void cachedProjects().then((projects) =>
      setProjectNames(new Map(projects.map((project) => [project.public_id, project.name]))),
    );
  }, []);

  useEffect(() => {
    load();

    return subscribeToChanges(load);
  }, [load]);

  if (changes.length === 0) return null;

  const discard = (change: PendingChange) =>
    Alert.alert(
      'Discard this change?',
      change.kind === 'create_project'
        ? 'The project and everything waiting for it will be removed from this phone. Its photos stay here, marked as not uploaded.'
        : 'It will be removed from this phone and not sent to JobLens.',
      [
        { text: 'Keep', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => void discardChange(change.id) },
      ],
    );

  return (
    <View style={styles.group}>
      <AppText variant="label" muted accessibilityRole="header">
        Changes
      </AppText>
      {changes.map((change) => (
        <View key={change.id} style={styles.row}>
          <View style={styles.rowText}>
            <AppText variant="label">
              {describeChange(change, projectNames.get(change.project_id) ?? null)}
            </AppText>
            <AppText variant="caption" muted>
              {change.state === 'failed' ? 'Not synced' : 'Waiting to sync'}
            </AppText>
            {change.state === 'failed' && change.error ? (
              <AppText variant="caption" muted>
                {change.error}
              </AppText>
            ) : null}
          </View>
          {change.state === 'failed' ? (
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                onPress={() => void retryChange(change.id)}
                style={styles.smallButton}
              >
                <AppText variant="label">Retry</AppText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => discard(change)}
                style={styles.smallButton}
              >
                <AppText variant="label">Discard</AppText>
              </Pressable>
            </View>
          ) : null}
        </View>
      ))}
      <AppText variant="label" muted accessibilityRole="header" style={styles.photos}>
        Photos
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: layout.radius,
  },
  rowText: { flex: 1, gap: 2 },
  actions: { gap: spacing.xs },
  smallButton: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: layout.radius,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  photos: { marginTop: spacing.md },
});
