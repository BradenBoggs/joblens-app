import type { Annotation } from './annotations';

/**
 * The marks with undo and redo. A drag changes `present` many times; it becomes one
 * undo step because `start` remembers the marks before it and `finish` records them.
 */
export type MarkupHistory = {
  past: Annotation[][];
  present: Annotation[];
  future: Annotation[][];
  /** The marks when the current drag started, while one is going on. */
  started: Annotation[] | null;
};

export type HistoryAction =
  | { type: 'load'; marks: Annotation[] }
  | { type: 'start' }
  | { type: 'change'; marks: Annotation[] }
  | { type: 'finish' }
  | { type: 'apply'; marks: Annotation[] }
  | { type: 'undo' }
  | { type: 'redo' };

const MAXIMUM_STEPS = 100;

export const emptyHistory: MarkupHistory = { past: [], present: [], future: [], started: null };

export function markupHistory(state: MarkupHistory, action: HistoryAction): MarkupHistory {
  switch (action.type) {
    case 'load':
      return { ...emptyHistory, present: action.marks };
    case 'start':
      return { ...state, started: state.present };
    case 'change':
      return { ...state, present: action.marks };
    case 'finish':
      return state.started === null || state.started === state.present
        ? { ...state, started: null }
        : record(state, state.started, state.present);
    case 'apply':
      return record(state, state.present, action.marks);
    case 'undo': {
      const previous = state.past.at(-1);

      return previous === undefined
        ? state
        : {
            past: state.past.slice(0, -1),
            present: previous,
            future: [state.present, ...state.future],
            started: null,
          };
    }
    case 'redo': {
      const [next, ...rest] = state.future;

      return next === undefined
        ? state
        : { past: [...state.past, state.present], present: next, future: rest, started: null };
    }
  }
}

function record(state: MarkupHistory, before: Annotation[], after: Annotation[]): MarkupHistory {
  return {
    past: [...state.past, before].slice(-MAXIMUM_STEPS),
    present: after,
    future: [],
    started: null,
  };
}
