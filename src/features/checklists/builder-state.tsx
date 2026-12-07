import * as Crypto from 'expo-crypto';
import { createContext, type PropsWithChildren, use, useState } from 'react';

import type { ChecklistItemFields, ChecklistStructure } from './project-checklists';

export type DraftItem = ChecklistItemFields & {
  /** The phone's key for the row while editing. */
  key: string;
  public_id?: string;
  version?: number;
};

export type Draft = {
  name: string;
  description: string;
  items: DraftItem[];
};

export function draftItem(
  fields: ChecklistItemFields & { public_id?: string; version?: number },
): DraftItem {
  return { key: Crypto.randomUUID(), ...fields };
}

/** What the builder sends: blank descriptions and instructions become null. */
export function structureOf(draft: Draft): ChecklistStructure {
  return {
    name: draft.name.trim(),
    description: draft.description.trim() === '' ? null : draft.description.trim(),
    items: draft.items.map((item) => ({
      ...(item.public_id ? { public_id: item.public_id, version: item.version } : {}),
      title: item.title.trim(),
      instructions: item.instructions?.trim() ? item.instructions.trim() : null,
      photo_required: item.photo_required,
    })),
  };
}

/** Why the draft can't be saved yet, or null. Same limits as the web. */
export function draftProblem(draft: Draft, needsItems: boolean): string | null {
  if (draft.name.trim() === '') return 'Add a name.';
  if (draft.name.trim().length > 120) return 'Keep the name to 120 characters.';
  if (needsItems && draft.items.length === 0) return 'Add at least one item.';
  if (draft.items.length > 100) return 'A checklist can have up to 100 items.';
  if (draft.items.some((item) => item.title.trim() === '')) return 'Every item needs a title.';

  return null;
}

/** Move one item up or down by one place. */
export function moveItem(items: DraftItem[], key: string, by: -1 | 1): DraftItem[] {
  const from = items.findIndex((item) => item.key === key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);

  return next;
}

type BuilderValue = {
  draft: Draft | null;
  setDraft: (update: (draft: Draft) => Draft) => void;
  start: (draft: Draft) => void;
  changed: boolean;
};

const BuilderContext = createContext<BuilderValue | null>(null);

/**
 * The checklist or template being built, shared by the builder page and its Edit item
 * sheet (both inside the builder's own stack), and nothing else.
 */
export function BuilderProvider({ children }: PropsWithChildren) {
  const [draft, setState] = useState<Draft | null>(null);
  const [changed, setChanged] = useState(false);
  const value: BuilderValue = {
    draft,
    changed,
    start: (initial) => {
      setState(initial);
      setChanged(false);
    },
    setDraft: (update) => {
      setState((current) => (current ? update(current) : current));
      setChanged(true);
    },
  };

  return <BuilderContext value={value}>{children}</BuilderContext>;
}

export function useBuilder(): BuilderValue {
  const value = use(BuilderContext);
  if (!value) throw new Error('useBuilder must be used inside a BuilderProvider.');

  return value;
}
