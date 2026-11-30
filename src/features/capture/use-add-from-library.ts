import { useCallback, useState } from 'react';

import { useToast } from '@/components/toast';

import { addPhotosFromLibrary, type CaptureProject } from './save-capture';

/**
 * "Upload from library" for one project: opens the phone's photo picker and
 * says how many photos were added. `busy` is true while the picker is open.
 */
export function useAddFromLibrary(project: CaptureProject | null | undefined) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const addFromLibrary = useCallback(async () => {
    if (!project || busy) return;
    setBusy(true);

    try {
      const added = await addPhotosFromLibrary(project);

      if (added > 0) {
        toast({
          title: added === 1 ? '1 photo added.' : `${added} photos added.`,
          message: 'They upload when you have service.',
        });
      }
    } catch {
      toast({ title: "Photos couldn't be added.", message: 'Try picking them again.' });
    } finally {
      setBusy(false);
    }
  }, [busy, project, toast]);

  return { addFromLibrary, busy };
}
