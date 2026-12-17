import { round2 } from '@/lib/utils';
import type { CharacterStats, StatName } from '@/lib/types';

export interface StatPillar {
  key: 'build' | 'mind' | 'body' | 'discipline';
  label: string;
  subtitle: string;
  stats: readonly StatName[];
  score: number;
  total: number;
}

const PILLAR_DEFS: Array<{
  key: StatPillar['key'];
  label: string;
  subtitle: string;
  stats: readonly StatName[];
}> = [
  { key: 'build', label: 'Build', subtitle: 'Coding · Creative · Finance', stats: ['coding_skill', 'creativity', 'finance'] },
  { key: 'mind', label: 'Mind', subtitle: 'Intelligence · Wisdom', stats: ['intelligence', 'wisdom'] },
  { key: 'body', label: 'Body', subtitle: 'Strength · Health', stats: ['strength', 'health'] },
  { key: 'discipline', label: 'Discipline', subtitle: 'Discipline · Comms · Charisma', stats: ['discipline', 'communication', 'charisma'] },
];

/** Rolls up the 10 persisted character stats into 4 crisp execution pillars. */
export function computePillars(stats: CharacterStats): { pillars: StatPillar[]; maxScore: number } {
  const pillars: StatPillar[] = PILLAR_DEFS.map((def) => {
    const total = def.stats.reduce((acc, s) => acc + (stats[s] ?? 0), 0);
    const score = round2(total / def.stats.length);
    return { ...def, score, total: round2(total) };
  });
  const highest = Math.max(5, ...pillars.map((p) => p.score));
  const maxScore = Math.max(10, Math.ceil((highest * 1.25) / 5) * 5);
  return { pillars, maxScore };
}
