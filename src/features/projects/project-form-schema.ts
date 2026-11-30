import { z } from 'zod';

const optionalText = z.string().trim();

/**
 * The New project and Edit details fields. The phone checks what it can before
 * saving; the server's rules still decide when the change is sent.
 */
export const projectFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Add a name for the project.').max(255),
    street: optionalText.max(255),
    city: optionalText.max(120),
    region: optionalText.max(120),
    postalCode: optionalText.max(32),
    description: optionalText.max(5000),
    customerName: optionalText.max(255),
    customerPhone: optionalText.max(50),
    customerEmail: optionalText
      .max(254)
      .refine((email) => email === '' || z.email().safeParse(email).success, {
        error: 'Enter an email address like name@company.com.',
      }),
  })
  .refine(
    (draft) =>
      draft.customerName !== '' || (draft.customerPhone === '' && draft.customerEmail === ''),
    {
      path: ['customerName'],
      error: 'Add the customer’s name, or leave phone and email empty.',
    },
  );

export type ProjectFormValues = z.input<typeof projectFormSchema>;
export type ProjectFormResult = z.output<typeof projectFormSchema>;
