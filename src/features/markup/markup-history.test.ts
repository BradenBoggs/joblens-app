import type { Annotation } from './annotations';
import { emptyHistory, markupHistory } from './markup-history';

const mark = (id: string): Annotation => ({
  id,
  type: 'pen',
  color: '#dc2626',
  stroke_width: 0.005,
  points: [0, 0, 1, 1],
});

describe('markup undo and redo', () => {
  it('makes one drag one undo step', () => {
    let state = markupHistory(emptyHistory, { type: 'load', marks: [] });
    state = markupHistory(state, { type: 'start' });
    state = markupHistory(state, { type: 'change', marks: [mark('a')] });
    state = markupHistory(state, { type: 'change', marks: [mark('a'), mark('b')] });
    state = markupHistory(state, { type: 'finish' });

    expect(state.past).toEqual([[]]);
    state = markupHistory(state, { type: 'undo' });
    expect(state.present).toEqual([]);
    state = markupHistory(state, { type: 'redo' });
    expect(state.present).toHaveLength(2);
  });

  it('forgets redo after a new change, and ignores a drag that changed nothing', () => {
    let state = markupHistory(emptyHistory, { type: 'apply', marks: [mark('a')] });
    state = markupHistory(state, { type: 'undo' });
    state = markupHistory(state, { type: 'apply', marks: [mark('b')] });
    expect(state.future).toEqual([]);

    state = markupHistory(state, { type: 'start' });
    state = markupHistory(state, { type: 'finish' });
    expect(state.past).toHaveLength(1);
  });
});
