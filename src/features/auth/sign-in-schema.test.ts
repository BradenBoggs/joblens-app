import { signInSchema } from './sign-in-schema';

const filled = { email: ' ann@company.com ', password: 'secret', code: '' };

describe('signInSchema', () => {
  it('needs an email and password and trims the email', () => {
    expect(signInSchema(false).parse(filled)).toEqual({
      email: 'ann@company.com',
      password: 'secret',
      code: '',
    });
    expect(signInSchema(false).safeParse({ ...filled, password: '' }).success).toBe(false);
  });

  it('needs the code once the server asks for it', () => {
    const result = signInSchema(true).safeParse(filled);

    expect(result.error?.issues[0]).toMatchObject({
      path: ['code'],
      message: 'Enter the code from your authenticator app.',
    });
    expect(signInSchema(true).safeParse({ ...filled, code: ' 123456 ' }).data?.code).toBe('123456');
  });
});
