import { useEffect, useState } from 'react';
import type { GateId, TrackId } from './tracks';

interface Base {
  id: string;
  track: TrackId;
  gate: GateId;
  difficulty: number;
  minutes: number;
  tags: string[];
  title: string;
  prompt: string;
  explanation: string;
  hints?: string[];
}
export interface McqItem extends Base {
  type: 'mcq';
  options: string[];
  answer: number[];
  multi?: boolean;
  option_notes?: string[];
}
export interface SqlItem extends Base {
  type: 'sql';
  tables: string[];
  ordered: boolean;
  assessment?: boolean;
  starter?: string;
  solution: string;
}
export interface PyTest {
  name: string;
  code: string;
  hidden?: boolean;
}
export interface PythonItem extends Base {
  type: 'python';
  kind: 'function' | 'stdout';
  packages?: string[];
  files?: string[];
  assessment?: boolean;
  starter: string;
  setup?: string;
  solution: string;
  tests?: PyTest[];
  expected_stdout?: string;
}
export interface CaseQuestion {
  id: string;
  prompt: string;
  answer: number;
  tolerance: number;
  unit?: string;
  relative?: boolean;
}
export interface CaseItem extends Base {
  type: 'case';
  files: string[];
  simulator: string;
  packages?: string[];
  questions: CaseQuestion[];
  written_task: string;
  rubric: { criterion: string; points: number; guidance?: string }[];
  starter?: string;
  reference_solution: string;
}
export interface FlashcardItem extends Base {
  type: 'flashcard';
  card_kind: 'definition' | 'formula' | 'marketer';
}

export type Item = McqItem | SqlItem | PythonItem | CaseItem | FlashcardItem;
export type QuestItem = McqItem | SqlItem | PythonItem;

export interface Bank {
  items: Item[];
  byId: Map<string, Item>;
  counts: Record<string, number>;
}

let bankPromise: Promise<Bank> | null = null;

export function loadBank(): Promise<Bank> {
  if (!bankPromise) {
    bankPromise = fetch(`${import.meta.env.BASE_URL}content/bank.json`)
      .then((r) => {
        if (!r.ok) throw new Error(`Could not load the question bank (${r.status})`);
        return r.json();
      })
      .then((raw: { items: Item[]; counts: Record<string, number> }) => ({
        items: raw.items,
        counts: raw.counts,
        byId: new Map(raw.items.map((i) => [i.id, i])),
      }))
      .catch((e) => {
        bankPromise = null;
        throw e;
      });
  }
  return bankPromise;
}

export function useBank(): { bank: Bank | null; error: string | null } {
  const [bank, setBank] = useState<Bank | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    loadBank().then(
      (b) => live && setBank(b),
      (e) => live && setError(String(e.message ?? e)),
    );
    return () => {
      live = false;
    };
  }, []);
  return { bank, error };
}

export function isQuest(i: Item): i is QuestItem {
  return i.type === 'mcq' || i.type === 'sql' || i.type === 'python';
}

export const TYPE_LABEL: Record<Item['type'], string> = {
  mcq: 'Multiple choice',
  sql: 'SQL',
  python: 'Python',
  case: 'Case lab',
  flashcard: 'Flashcard',
};

export function dataUrl(path: string): string {
  return `${import.meta.env.BASE_URL}data/py/${path.split('/').pop()}`;
}
