import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { AppText } from '@/components/app-text';
import { Icon } from '@/components/icon';
import { useToast } from '@/components/toast';
import { SheetContent } from '@/features/collections/collection-sheets';
import { useProjects } from '@/features/projects/use-projects';
import { colors, layout, spacing } from '@/theme/tokens';

import { capturesQuery } from './captures';
import { moveCapture } from './upload-queue';

/** Move a photo whose project was deleted into another project, as a sheet. */
export function MovePhotoScreen({ captureId }: { captureId: string }) {
  const router = useRouter();
  const toast = useToast();
  const { projects } = useProjects();
  const { data: captures } = useQuery(capturesQuery);
  const capture = captures?.find((candidate) => candidate.id === captureId);
  // Projects only on this phone can't take an upload until JobLens has created them.
  const choices = (projects ?? []).filter(
    (project) =>
      project.public_id !== capture?.project_public_id && !project.public_id.startsWith('local-'),
  );

  const move = async (project: { public_id: string; name: string }) => {
    await moveCapture(captureId, project);
    router.back();
    toast({ title: `Moved to ${project.name}.` });
  };

  return (
    <SheetContent title="Move photo to">
      <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
        {choices.map((project) => (
          <Pressable
            key={project.public_id}
            accessibilityRole="button"
            onPress={() => void move(project)}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
          >
            <Icon name="folder" size={22} color={colors.secondary} />
            <AppText variant="label" numberOfLines={1} style={styles.flex}>
              {project.name}
            </AppText>
          </Pressable>
        ))}
        {projects !== null && choices.length === 0 ? (
          <AppText variant="caption" muted>
            No other projects are saved on this phone. Open Projects once with signal.
          </AppText>
        ) : null}
      </ScrollView>
    </SheetContent>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  list: { flexGrow: 0, maxHeight: 420 },
  listContent: { gap: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: layout.touchTarget,
    paddingHorizontal: spacing.sm,
    borderRadius: layout.radius,
  },
  pressed: { backgroundColor: colors.surface },
});
