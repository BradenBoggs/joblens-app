import { z } from 'zod';

/** A field that may be left empty: trimmed, and saved as no value (null) when empty. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max)
    .transform((value) => value || null);
}

/**
 * The New project and Edit details fields. The phone checks what it can before
 * saving; the server's rules still decide when the change is sent.
 */
export const projectFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Add a name for the project.').max(255),
    street: optionalText(255),
    city: optionalText(120),
    region: optionalText(120),
    postalCode: optionalText(32),
    description: optionalText(5000),
    customerName: optionalText(255),
    customerPhone: optionalText(50),
    customerEmail: z
      .string()
      .trim()
      .max(254)
      .pipe(
        z.union([
          z.literal(''),
          z.email({ error: 'Enter an email address like name@company.com.' }),
        ]),
      )
      .transform((value) => value || null),
  })
  .refine(
    (draft) =>
      draft.customerName !== null || (draft.customerPhone === null && draft.customerEmail === null),
    {
      path: ['customerName'],
      error: 'Add the customer’s name, or leave phone and email empty.',
    },
  );

export type ProjectFormValues = z.input<typeof projectFormSchema>;
export type ProjectFormResult = z.output<typeof projectFormSchema>;
