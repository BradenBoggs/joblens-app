import { projectFormSchema } from './project-form-schema';

const empty = {
  name: 'Miller kitchen',
  street: '',
  city: '',
  region: '',
  postalCode: '',
  description: '',
  customerName: '',
  customerPhone: '',
  customerEmail: '',
};

function errors(values: Partial<typeof empty>) {
  const result = projectFormSchema.safeParse({ ...empty, ...values });

  return result.success
    ? {}
    : Object.fromEntries(result.error.issues.map((i) => [i.path[0], i.message]));
}

describe('projectFormSchema', () => {
  it('needs a name and trims every field', () => {
    expect(errors({ name: '   ' })).toEqual({ name: 'Add a name for the project.' });
    expect(projectFormSchema.parse({ ...empty, name: ' Miller ', city: ' Dothan ' })).toMatchObject(
      {
        name: 'Miller',
        city: 'Dothan',
      },
    );
  });

  it('accepts an empty email and refuses a malformed one', () => {
    expect(errors({ customerName: 'Ann', customerEmail: '  ' })).toEqual({});
    expect(errors({ customerName: 'Ann', customerEmail: 'ann@' })).toEqual({
      customerEmail: 'Enter an email address like name@company.com.',
    });
  });

  it('needs the customer’s name when a phone or email is given', () => {
    expect(errors({ customerPhone: '555-0100' })).toEqual({
      customerName: 'Add the customer’s name, or leave phone and email empty.',
    });
    expect(errors({ customerName: 'Ann', customerPhone: '555-0100' })).toEqual({});
  });
});
