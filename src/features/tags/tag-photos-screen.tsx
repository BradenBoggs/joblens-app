import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';

import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { useToast } from '@/components/toast';
import { SheetContent } from '@/features/collections/collection-sheets';
import { useConnection } from '@/features/connection/connection-provider';
import { type Capture, capturesQuery, updateCapture } from '@/features/uploads/captures';

import { findOrCreateTag, savedMedia, tagMedia } from './tag-changes';
import { TagPicker } from './tag-picker';
import { type MediaTag, type Tag, type TagState, tagStateFor } from './tags';
import { useTags } from './use-tags';

function captureTagIds(capture: Capture): string[] {
  return capture.tag_ids ? (JSON.parse(capture.tag_ids) as string[]) : [];
}

/**
 * Tag photos, as a sheet: one tap turns a tag on for every picked photo or off
 * for all of them. A tag on only some of them is dashed and shows "2 of 3";
 * tapping it adds it to the rest. Works on photos JobLens has (`mediaIds`) and on
 * photos just taken (`captureIds`, from Change on the camera's closing toast),
 * whether or not they have uploaded yet.
 */
export function TagPhotosScreen({
  projectId,
  mediaIds,
  captureIds = [],
}: {
  projectId: string;
  mediaIds: string[];
  captureIds?: string[];
}) {
  const router = useRouter();
  const toast = useToast();
  const { offline } = useConnection();
  const { tags } = useTags(projectId);
  const { data: allCaptures } = useQuery(capturesQuery);
  const captures = useMemo(
    () => (allCaptures ?? []).filter((capture) => captureIds.includes(capture.id)),
    [allCaptures, captureIds],
  );
  const [chosen, setChosen] = useState<Map<string, 'on' | 'off'>>(new Map());
  const [created, setCreated] = useState<Tag[]>([]);

  const allTags = [
    ...(tags ?? []),
    ...created.filter((tag) => !tags?.some((other) => other.public_id === tag.public_id)),
  ];
  const asMediaTags = (ids: string[]): MediaTag[] =>
    ids.map((id) => ({
      public_id: id,
      name: allTags.find((tag) => tag.public_id === id)?.name ?? '',
      archived: false,
    }));
  const photoTags = [
    ...savedMedia(projectId, mediaIds).map((item) => item.tags ?? []),
    ...captures.map((capture) => asMediaTags(captureTagIds(capture))),
  ];
  const count = mediaIds.length + captures.length;
  const photos = `${count} ${count === 1 ? 'photo' : 'photos'}`;

  const startingState = (tag: Tag): TagState =>
    photoTags.length === 0 ? 'off' : tagStateFor(tag.public_id, photoTags);
  const stateOf = (tag: Tag): TagState => chosen.get(tag.public_id) ?? startingState(tag);
  const choose = (tag: Tag, state: 'on' | 'off') =>
    setChosen((current) => new Map(current).set(tag.public_id, state));
  const carrying = (tag: Tag) =>
    photoTags.filter((list) => list.some((other) => other.public_id === tag.public_id)).length;

  const done = async () => {
    const add = allTags.filter(
      (tag) => chosen.get(tag.public_id) === 'on' && startingState(tag) !== 'on',
    );
    const remove = allTags.filter(
      (tag) => chosen.get(tag.public_id) === 'off' && startingState(tag) !== 'off',
    );
    const changed = add.length > 0 || remove.length > 0;

    if (changed) {
      const onJobLens = [...mediaIds];
      for (const capture of captures) {
        const before = captureTagIds(capture);
        const after = [
          ...before.filter((id) => !remove.some((tag) => tag.public_id === id)),
          ...add.map((tag) => tag.public_id).filter((id) => !before.includes(id)),
        ];
        if (capture.state === 'done' && capture.media_public_id) {
          onJobLens.push(capture.media_public_id);
        } else {
          // One already sent keeps the tags it was sent with, to fix once JobLens accepts it.
          await updateCapture(capture.id, {
            tag_ids: after.length > 0 ? JSON.stringify(after) : null,
            ...(capture.media_public_id && !capture.tags_sent
              ? { tags_sent: JSON.stringify(before) }
              : {}),
          });
        }
      }
      await tagMedia(projectId, onJobLens, add, remove);
    }

    router.back();
    if (changed) {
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
            ? `${carrying(tag)} of ${count}`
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
      {count > 1 ? (
        <AppText variant="caption" muted>
          Solid is on every photo. Dashed is on some: tap to add it to the rest, tap again to take
          it off all of them.
        </AppText>
      ) : null}
      <Button label="Done" onPress={() => void done()} />
    </SheetContent>
  );
}
