import { newCollectionSchema } from './new-collection-schema';

describe('newCollectionSchema', () => {
  const schema = newCollectionSchema(['Final walkthrough']);

  it('trims the name and refuses an empty one', () => {
    expect(schema.parse({ name: '  Kitchen ' })).toEqual({ name: 'Kitchen' });
    expect(schema.safeParse({ name: '  ' }).success).toBe(false);
  });

  it('refuses a name the project already has, ignoring case', () => {
    const result = schema.safeParse({ name: 'final WALKTHROUGH ' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(
      'This project already has a collection with this name.',
    );
  });
});
