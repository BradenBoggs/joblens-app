import { useRouter } from 'expo-router';
import { useState } from 'react';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { SheetContent } from '@/features/collections/collection-sheets';

import { findOrCreateTag } from './tag-changes';
import { TagPicker } from './tag-picker';
import { useTags } from './use-tags';

/**
 * "Tags for new photos", as a sheet over the camera: every photo taken gets the
 * tags that are on until they are changed. Done hands the choice back to the camera.
 */
export function CameraTagsScreen({ projectId, tagIds }: { projectId: string; tagIds: string[] }) {
  const router = useRouter();
  const { tags } = useTags(projectId);
  const [selected, setSelected] = useState(tagIds);

  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id) ? current.filter((other) => other !== id) : [...current, id],
    );

  const done = () =>
    router.dismissTo({
      pathname: '/projects/[projectId]/camera',
      params: { projectId, tags: selected.join(',') },
    });

  return (
    <SheetContent title="Tags for new photos">
      <AppText variant="caption" muted>
        Added to every photo you take until you change them.
      </AppText>
      <TagPicker
        tags={tags}
        stateOf={(tag) => (selected.includes(tag.public_id) ? 'on' : 'off')}
        onToggle={(tag) => toggle(tag.public_id)}
        onCreate={(name) =>
          void findOrCreateTag(projectId, name, tags ?? []).then((tag) =>
            setSelected((current) =>
              current.includes(tag.public_id) ? current : [...current, tag.public_id],
            ),
          )
        }
      />
      <Button label="Done" onPress={done} />
    </SheetContent>
  );
}
