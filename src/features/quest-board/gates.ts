import { previousGate, type GateId } from '../../lib/tracks';
import type { Progress } from '../../lib/progress';
import type { Item, QuestItem } from '../../lib/content';
import { isQuest } from '../../lib/content';

export const GATE_PASS_MARK = 0.7;

/** Gate 1 of each track is open. Gate n opens when gate n-1's pass test is passed. */
export function gateUnlocked(gate: string, p: Progress): boolean {
  const prev = previousGate(gate as GateId);
  return !prev || !!p.gates[prev];
}

export function gatePassed(gate: string, p: Progress): boolean {
  return !!p.gates[gate];
}

export function gateQuests(items: Item[], gate: string): QuestItem[] {
  return items.filter((i): i is QuestItem => isQuest(i) && i.gate === gate);
}

export function gateStats(items: Item[], gate: string, p: Progress) {
  const quests = gateQuests(items, gate);
  const solved = quests.filter((q) => p.attempts[q.id]?.solved).length;
  const tried = quests.filter((q) => (p.attempts[q.id]?.tries ?? 0) > 0).length;
  return { total: quests.length, solved, tried };
}
