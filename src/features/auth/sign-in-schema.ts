import { z } from 'zod';

/**
 * The sign-in fields. The code is asked for only after the server says the
 * account uses two-factor authentication; from then on it is required.
 */
export function signInSchema(needsCode: boolean) {
  return z.object({
    email: z.string().trim().min(1, 'Enter your email address.'),
    password: z.string().min(1, 'Enter your password.'),
    code: needsCode
      ? z.string().trim().min(1, 'Enter the code from your authenticator app.')
      : z.string().trim(),
  });
}

export type SignInValues = z.infer<ReturnType<typeof signInSchema>>;
