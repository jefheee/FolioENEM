export const INCIDENCE_WINDOW = 10;

export interface TopicIncidenceSummary {
  topicKey: string;
  area: string;
  discipline: string;
  topic: string;
  questionCount: number;
  weight: number;
}

export function normalizeIncidenceWeight(count: number, maxCount: number): number {
  if (maxCount <= 0) return 1.0;
  const ratio = count / maxCount;
  // Escala 1.0 .. 5.0 para ordenação "Mais Cobrados" e Radar de Prioridades
  return Number((1 + ratio * 4).toFixed(2));
}
