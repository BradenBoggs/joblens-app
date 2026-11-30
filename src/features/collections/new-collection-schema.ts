import { z } from 'zod';

/** A collection needs a name no other collection in the project has, ignoring case. */
export function newCollectionSchema(existingNames: string[]) {
  const taken = new Set(existingNames.map((existing) => existing.trim().toLowerCase()));

  return z.object({
    name: z
      .string()
      .trim()
      .min(1, 'Add a name for the collection.')
      .max(255)
      .refine((name) => !taken.has(name.toLowerCase()), {
        error: 'This project already has a collection with this name.',
      }),
  });
}

export type NewCollectionValues = z.input<ReturnType<typeof newCollectionSchema>>;
