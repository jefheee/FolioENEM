export const MASTERY_RECENT = 10;
export const MASTERY_MIN_ANSWERS = 3;
export const MASTERED_MIN_ANSWERS = 5;
export const MASTERED_ACCURACY = 0.7;

export type MasteryState = 'nao-visto' | 'praticando' | 'dominado';

export interface TopicAnswers {
  total: number;
  correct: number;
  recent: boolean[];
}

export interface TopicMastery {
  state: MasteryState;
  mastery: number;
  answered: number;
  accuracy: number | null;
}

export interface AnswerForMastery {
  topicKey: string;
  isCorrect: boolean;
}

export function foldTopicAnswers(answers: Iterable<AnswerForMastery>): Map<string, TopicAnswers> {
  const out = new Map<string, TopicAnswers>();
  for (const a of answers) {
    if (!a.topicKey) continue;
    const t = out.get(a.topicKey) ?? { total: 0, correct: 0, recent: [] };
    t.total += 1;
    if (a.isCorrect) t.correct += 1;
    if (t.recent.length < MASTERY_RECENT) t.recent.push(a.isCorrect);
    out.set(a.topicKey, t);
  }
  return out;
}

export function topicMastery(a: TopicAnswers | undefined): TopicMastery {
  if (!a || a.total === 0 || a.recent.length === 0) {
    return { state: 'nao-visto', mastery: 0, answered: 0, accuracy: null };
  }
  const recentAccuracy = a.recent.filter(Boolean).length / Math.min(a.recent.length, MASTERY_RECENT);
  const accuracy = Math.round(recentAccuracy * 100);
  if (a.total < MASTERY_MIN_ANSWERS) {
    return { state: 'nao-visto', mastery: recentAccuracy, answered: a.total, accuracy };
  }
  const state: MasteryState =
    a.total >= MASTERED_MIN_ANSWERS && recentAccuracy >= MASTERED_ACCURACY
      ? 'dominado'
      : 'praticando';
  return { state, mastery: recentAccuracy, answered: a.total, accuracy };
}

export interface PriorityRadarItem {
  area: string;
  discipline: string;
  topic: string;
  incidenceWeight: number;
  answered: number;
  accuracyPct: number;
  priorityScore: number;
}

export function computePriorityRadar(
  rows: Array<{
    area: string;
    discipline: string;
    topic: string;
    incidenceWeight: number;
    answered: number;
    accuracyPct: number;
  }>,
): PriorityRadarItem[] {
  return rows
    .map((r) => {
      const weakness = 1 - r.accuracyPct / 100;
      const priorityScore = Number((r.incidenceWeight * (0.35 + weakness)).toFixed(2));
      return { ...r, priorityScore };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);
}
