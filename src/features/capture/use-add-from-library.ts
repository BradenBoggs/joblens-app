import { useCallback, useState } from 'react';

import { useToast } from '@/components/toast';

import { mediaCount } from './media-count';
import { addFromLibrary as pickFromLibrary, type CaptureProject } from './save-capture';

/**
 * "Upload from library" for one project: opens the phone's picker for photos and
 * videos and says how many were added. `busy` is true while the picker is open.
 */
export function useAddFromLibrary(project: CaptureProject | null | undefined) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const addFromLibrary = useCallback(async () => {
    if (!project || busy) return;
    setBusy(true);

    try {
      const added = mediaCount(await pickFromLibrary(project));

      if (added) {
        toast({ title: `${added} added.` });
      }
    } catch {
      toast({ title: "Couldn't add them.", message: 'Try picking them again.' });
    } finally {
      setBusy(false);
    }
  }, [busy, project, toast]);

  return { addFromLibrary, busy };
}
