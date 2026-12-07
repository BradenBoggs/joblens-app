import { elapsedLabel } from './record-button';

describe('elapsedLabel', () => {
  it('shows minutes and seconds, and hours once past an hour', () => {
    expect(elapsedLabel(0)).toBe('0:00');
    expect(elapsedLabel(42_400)).toBe('0:42');
    expect(elapsedLabel(75 * 60 * 1000)).toBe('1:15:00');
  });
});
