/**
 * Teoria de Resposta ao Item (TRI) — modelo logístico de 3 parâmetros (3PL)
 * Estima habilidade θ via EAP (Expected A Posteriori) com prior normal padrão
 * e converte para escala ENEM (média 500, desvio 100, 0..1000), além de
 * calcular um índice de coerência pedagógica (acertar fáceis antes de difíceis).
 */

export interface CalibratedItem {
  a: number; // discriminação
  b: number; // dificuldade (-3..+3)
  c: number; // acerto ao acaso (0..1)
  correct: boolean;
}

export function probability3PL(theta: number, a: number, b: number, c: number): number {
  return c + (1 - c) / (1 + Math.exp(-a * (theta - b)));
}

export function estimateTheta(items: CalibratedItem[]): number | null {
  if (items.length === 0) return null;

  const MIN = -4;
  const MAX = 4;
  const STEP = 0.05;

  let weightedSum = 0;
  let norm = 0;

  for (let theta = MIN; theta <= MAX + 1e-9; theta += STEP) {
    const prior = Math.exp(-(theta * theta) / 2);
    let logLikelihood = 0;
    for (const item of items) {
      const p = Math.min(0.9999, Math.max(0.0001, probability3PL(theta, item.a, item.b, item.c)));
      logLikelihood += Math.log(item.correct ? p : 1 - p);
    }
    const w = prior * Math.exp(logLikelihood);
    weightedSum += theta * w;
    norm += w;
  }

  if (norm === 0 || !Number.isFinite(norm)) return null;
  return weightedSum / norm;
}

export function thetaToEnemScore(theta: number): number {
  const score = 500 + 100 * theta;
  return Math.round(Math.max(0, Math.min(1000, score)) * 10) / 10;
}

export function estimateTriScore(items: CalibratedItem[]): {
  triScore: number | null;
  coherencePct: number;
} {
  if (items.length === 0) return { triScore: null, coherencePct: 0 };

  const theta = estimateTheta(items);
  const triScore = theta === null ? null : thetaToEnemScore(theta);

  // Coerência pedagógica: entre pares (fácil, difícil) com resultados distintos,
  // quantas vezes o estudante acertou a fácil e errou a difícil.
  const easyItems = items.filter((i) => i.b < 0);
  const hardItems = items.filter((i) => i.b >= 0);

  let coherentPairs = 0;
  let totalPairs = 0;
  for (const e of easyItems) {
    for (const h of hardItems) {
      if (e.correct !== h.correct) {
        totalPairs += 1;
        if (e.correct && !h.correct) coherentPairs += 1;
      }
    }
  }

  const coherencePct =
    totalPairs === 0 ? 100 : Math.round((coherentPairs / totalPairs) * 100);

  return { triScore, coherencePct };
}
