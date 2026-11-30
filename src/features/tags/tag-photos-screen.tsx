import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { useToast } from '@/components/toast';
import { SheetContent } from '@/features/collections/collection-sheets';
import { useConnection } from '@/features/connection/connection-provider';

import { findOrCreateTag, savedMedia, tagMedia } from './tag-changes';
import { TagPicker } from './tag-picker';
import { type Tag, type TagState, tagStateFor } from './tags';
import { useTags } from './use-tags';

/**
 * Tag photos JobLens already has, as a sheet: one tap turns a tag on for every
 * picked photo or off for all of them. A tag on only some of them is dashed and
 * shows "2 of 3"; tapping it adds it to the rest.
 */
export function TagPhotosScreen({
  projectId,
  mediaIds,
}: {
  projectId: string;
  mediaIds: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { tags } = useTags(projectId);
  const photoTags = useMemo(
    () => savedMedia(projectId, mediaIds).map((item) => item.tags ?? []),
    [mediaIds, projectId],
  );
  const [chosen, setChosen] = useState<Map<string, 'on' | 'off'>>(new Map());
  const [created, setCreated] = useState<Tag[]>([]);
  const photos = `${mediaIds.length} ${mediaIds.length === 1 ? 'photo' : 'photos'}`;

  const startingState = (tag: Tag): TagState =>
    photoTags.length === 0 ? 'off' : tagStateFor(tag.public_id, photoTags);
  const stateOf = (tag: Tag): TagState => chosen.get(tag.public_id) ?? startingState(tag);
  const choose = (tag: Tag, state: 'on' | 'off') =>
    setChosen((current) => new Map(current).set(tag.public_id, state));

  const carrying = (tag: Tag) =>
    photoTags.filter((list) => list.some((other) => other.public_id === tag.public_id)).length;

  const allTags = [
    ...(tags ?? []),
    ...created.filter((tag) => !tags?.some((t) => t.public_id === tag.public_id)),
  ];

  const done = async () => {
    const add = allTags.filter(
      (tag) => chosen.get(tag.public_id) === 'on' && startingState(tag) !== 'on',
    );
    const remove = allTags.filter(
      (tag) => chosen.get(tag.public_id) === 'off' && startingState(tag) !== 'off',
    );
    await tagMedia(projectId, mediaIds, add, remove);
    router.back();
    if (add.length > 0 || remove.length > 0) {
      toast({
        title:
          add.length > 0
            ? `Tagged ${photos} ${add.map((tag) => tag.name).join(', ')}.`
            : `Tags updated on ${photos}.`,
        message: offline ? 'It syncs when you have signal.' : undefined,
        offline,
      });
    }
  };

  return (
    <SheetContent title={`Tag ${photos}`}>
      <TagPicker
        tags={created.length === 0 && !tags ? tags : allTags}
        stateOf={stateOf}
        countOf={(tag) =>
          stateOf(tag) === 'some'
            ? `${carrying(tag)} of ${mediaIds.length}`
            : tag.waiting
              ? undefined
              : tag.media_count
        }
        onToggle={(tag) => choose(tag, stateOf(tag) === 'on' ? 'off' : 'on')}
        onCreate={(name) =>
          void findOrCreateTag(projectId, name, allTags).then((tag) => {
            setCreated((current) => [...current, tag]);
            choose(tag, 'on');
          })
        }
      />
      {mediaIds.length > 1 ? (
        <AppText variant="caption" muted>
          Solid is on every photo. Dashed is on some: tap to add it to the rest, tap again to take
          it off all of them.
        </AppText>
      ) : null}
      <Button label="Done" onPress={() => void done()} />
    </SheetContent>
  );
}
