import type {
  ExtractedCognitiveGap,
  FsrsGapCard,
  FsrsRating,
  InterferenceCategory,
  LanguageCode,
  NeuralAppState,
} from '../types/neural';

export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;

/**
 * FSRS v4.5 default parameter vector (w0..w16) from Free Spaced Repetition Scheduler.
 * Power-law forgetting curve: R(t, S) = (1 + FACTOR * t / S) ^ DECAY
 * where DECAY = -0.5 and FACTOR = 19 / 81 ensures R(S, S) = 0.90.
 */
const DECAY = -0.5;
const FACTOR = 19 / 81;

const W = [
  0.40255, // w0: initial S for Again
  1.18385, // w1: initial S for Hard
  3.173,   // w2: initial S for Good
  15.69105,// w3: initial S for Easy
  7.1949,  // w4: initial D baseline
  0.5345,  // w5: initial D grade slope
  1.4604,  // w6: D update step
  0.0046,  // w7: D mean reversion weight
  1.54575, // w8: S recall exp multiplier
  0.1192,  // w9: S recall power decay
  1.01925, // w10: S recall retrievability factor
  1.9395,  // w11: S lapse base
  0.11,    // w12: S lapse difficulty power
  0.29605, // w13: S lapse stability power
  2.2698,  // w14: S lapse retrievability exp
  0.2315,  // w15: Hard penalty
  2.9898,  // w16: Easy bonus
] as const;

function clampDifficulty(d: number): number {
  return Math.round(Math.min(10, Math.max(1, d)) * 100) / 100;
}

function initialDifficulty(rating: FsrsRating): number {
  return clampDifficulty(W[4] - Math.exp(W[5] * (rating - 1)) + 1);
}

/**
 * Exact FSRS v4.5 power-law retrievability R(t, S) in [0, 1].
 * At elapsedDays === stability, R === 0.90 exactly.
 */
export function fsrsRetrievability(
  elapsedDays: number,
  stabilityDays: number,
): number {
  const t = Math.max(0, elapsedDays);
  const s = Math.max(0.01, stabilityDays);
  const r = Math.pow(1 + (FACTOR * t) / s, DECAY);
  return Math.max(0.01, Math.min(1, r));
}

export function getCardRetrievability(
  card: FsrsGapCard,
  nowMs: number = Date.now(),
): number {
  const elapsedDays = Math.max(0, (nowMs - card.lastReviewedAt) / MS_PER_DAY);
  return fsrsRetrievability(elapsedDays, card.stability);
}

/**
 * Exact FSRS interval in days to reach targetRetention (default 0.90).
 */
export function fsrsOptimalIntervalDays(
  stabilityDays: number,
  targetRetention: number = 0.9,
): number {
  const safeS = Math.max(0.01, stabilityDays);
  const safeR = Math.min(0.99, Math.max(0.5, targetRetention));
  const raw = (safeS / FACTOR) * (Math.pow(safeR, 1 / DECAY) - 1);
  return Math.min(365, Math.max(0.00694, raw)); // min ~10 minutes
}

/**
 * Computes the next FSRS v4.5 state after a metacognitive rating (1..4).
 */
export function reviewFsrsCard(
  card: FsrsGapCard,
  rating: FsrsRating,
  nowMs: number = Date.now(),
): FsrsGapCard {
  const elapsedDays = Math.max(0, (nowMs - card.lastReviewedAt) / MS_PER_DAY);
  const r = fsrsRetrievability(elapsedDays, card.stability);

  let nextStability: number;
  let nextDifficulty: number;
  let nextReps = card.reps;
  let nextLapses = card.lapses;

  if (card.reps === 0) {
    nextStability = W[rating - 1];
    nextDifficulty = initialDifficulty(rating);
    if (rating === 1) {
      nextLapses += 1;
      nextStability = 0.0104; // ~15 minutes immediate re-test
    } else {
      nextReps = 1;
    }
  } else {
    // Mean-reversion difficulty update
    const d0 = initialDifficulty(3);
    nextDifficulty = clampDifficulty(
      W[7] * d0 + (1 - W[7]) * (card.difficulty - W[6] * (rating - 3)),
    );

    if (rating === 1) {
      nextLapses += 1;
      nextReps = 0;
      const lapseS =
        W[11] *
        Math.pow(nextDifficulty, -W[12]) *
        (Math.pow(card.stability + 1, W[13]) - 1) *
        Math.exp(W[14] * (1 - r));
      nextStability = Math.max(0.0104, Math.min(card.stability * 0.5, lapseS));
    } else {
      nextReps += 1;
      const hardPenalty = rating === 2 ? W[15] : 1;
      const easyBonus = rating === 4 ? W[16] : 1;
      const inc =
        Math.exp(W[8]) *
        (11 - nextDifficulty) *
        Math.pow(card.stability, -W[9]) *
        (Math.exp(W[10] * (1 - r)) - 1) *
        hardPenalty *
        easyBonus;
      nextStability = Math.max(0.1, card.stability * (1 + inc));
    }
  }

  nextStability = Math.round(Math.min(365, nextStability) * 1000) / 1000;
  const intervalDays =
    rating === 1
      ? Math.min(0.02, fsrsOptimalIntervalDays(nextStability, 0.9))
      : fsrsOptimalIntervalDays(nextStability, 0.9);

  return {
    ...card,
    stability: nextStability,
    difficulty: nextDifficulty,
    intervalDays: Math.round(intervalDays * 1000) / 1000,
    reps: nextReps,
    lapses: nextLapses,
    lastReviewedAt: nowMs,
    nextReviewAt: nowMs + intervalDays * MS_PER_DAY,
    lastRating: rating,
  };
}

/**
 * Formats FSRS intervals cleanly into minutes, hours, or days.
 */
export function formatFsrsIntervalPt(intervalDays: number): string {
  const mins = Math.round(intervalDays * 24 * 60);
  if (mins < 60) {
    return `${Math.max(10, mins)} min`;
  }
  const hours = intervalDays * 24;
  if (hours < 24) {
    return `${Math.round(hours)} h`;
  }
  const days = Math.round(intervalDays);
  return days === 1 ? '1 dia' : `${days} dias`;
}

export function previewFsrsIntervals(
  card: FsrsGapCard,
  nowMs: number = Date.now(),
): Record<FsrsRating, string> {
  return {
    1: formatFsrsIntervalPt(reviewFsrsCard(card, 1, nowMs).intervalDays),
    2: formatFsrsIntervalPt(reviewFsrsCard(card, 2, nowMs).intervalDays),
    3: formatFsrsIntervalPt(reviewFsrsCard(card, 3, nowMs).intervalDays),
    4: formatFsrsIntervalPt(reviewFsrsCard(card, 4, nowMs).intervalDays),
  };
}

/**
 * Automatically ingests missed auditory chunks or L1 interference gaps into the FSRS Critical Queue.
 * If the chunk already exists, resets its stability downward (lapse) so it returns sooner in a new context.
 */
export function ingestCognitiveGaps(
  existingQueue: FsrsGapCard[],
  gaps: ExtractedCognitiveGap[],
  language: LanguageCode,
  originDomain: string,
  nowMs: number = Date.now(),
): FsrsGapCard[] {
  if (!gaps.length) return existingQueue;
  const updated = [...existingQueue];

  for (const gap of gaps) {
    const cleanChunk = gap.chunk.trim();
    if (!cleanChunk) continue;
    const norm = cleanChunk.toLowerCase();
    const existingIdx = updated.findIndex(
      (c) => c.language === language && c.chunk.toLowerCase() === norm,
    );

    if (existingIdx >= 0) {
      const prev = updated[existingIdx];
      updated[existingIdx] = {
        ...reviewFsrsCard(prev, 1, nowMs),
        originContextPt: gap.contextPt || prev.originContextPt,
        originDomain,
        explanationPt: gap.explanationPt || prev.explanationPt,
      };
    } else {
      // Newly discovered error starts with short initial stability (0.04 days ~ 58 min)
      const initialS = 0.04;
      const intervalDays = 0.014; // ~20 min critical re-exposure window
      updated.unshift({
        id: `gap-${language}-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
        language,
        chunk: cleanChunk,
        originContextPt: gap.contextPt,
        originDomain,
        interferenceType: gap.interferenceType,
        explanationPt: gap.explanationPt,
        stability: initialS,
        difficulty: 6.4,
        intervalDays,
        reps: 0,
        lapses: 1,
        createdAt: nowMs,
        lastReviewedAt: nowMs,
        nextReviewAt: nowMs + intervalDays * MS_PER_DAY,
      });
    }
  }

  return updated;
}

/**
 * Sorts cards for the active language by urgency (lowest retrievability / earliest due date first).
 */
export function getSortedFsrsQueue(
  queue: FsrsGapCard[],
  language: LanguageCode,
  nowMs: number = Date.now(),
): Array<{ card: FsrsGapCard; retrievabilityPct: number; isDue: boolean }> {
  return queue
    .filter((c) => c.language === language)
    .map((card) => {
      const r = getCardRetrievability(card, nowMs);
      const retrievabilityPct = Math.round(r * 100);
      const isDue = card.nextReviewAt <= nowMs || retrievabilityPct <= 85;
      return { card, retrievabilityPct, isDue };
    })
    .sort((a, b) => {
      if (a.isDue !== b.isDue) return a.isDue ? -1 : 1;
      return a.retrievabilityPct - b.retrievabilityPct;
    });
}

export interface CognitiveDiagnosticsSummary {
  avgAuditorySpeed: number;
  avgLatencySec: number;
  avgComprehensionPct: number;
  avgNaturalnessPct: number;
  masteredCount: number;
  interferenceCount: number;
  dueCriticalCount: number;
  avgRetentionPct: number;
  interferenceBreakdown: Record<InterferenceCategory, number>;
}

export function computeCognitiveDiagnostics(
  state: NeuralAppState,
  nowMs: number = Date.now(),
): CognitiveDiagnosticsSummary {
  const lang = state.language;
  const langCards = state.fsrsQueue.filter((c) => c.language === lang);
  const langAudio = state.auditoryHistory.filter((h) => h.language === lang);
  const langNat = state.naturalnessHistory.filter((n) => n.language === lang);

  let masteredCount = 0;
  let interferenceCount = 0;
  let dueCriticalCount = 0;
  let retentionSum = 0;

  const interferenceBreakdown: Record<InterferenceCategory, number> = {
    fonetica: 0,
    estrutura: 0,
    falso_cognato: 0,
    vocabulario: 0,
  };

  for (const card of langCards) {
    const rPct = Math.round(getCardRetrievability(card, nowMs) * 100);
    retentionSum += rPct;
    if (card.nextReviewAt <= nowMs || rPct <= 85) {
      dueCriticalCount += 1;
    }
    if (card.stability >= 7) {
      masteredCount += 1;
    } else {
      interferenceCount += 1;
      interferenceBreakdown[card.interferenceType] += 1;
    }
  }

  const avgAuditorySpeed =
    langAudio.length > 0
      ? Math.round(
          (langAudio.reduce((acc, s) => acc + s.playbackSpeed, 0) / langAudio.length) * 100,
        ) / 100
      : 1.0;

  const avgLatencySec =
    langAudio.length > 0
      ? Math.round(
          (langAudio.reduce((acc, s) => acc + s.latencySec, 0) / langAudio.length) * 10,
        ) / 10
      : 0;

  const avgComprehensionPct =
    langAudio.length > 0
      ? Math.round(
          langAudio.reduce((acc, s) => acc + s.comprehensionScore, 0) / langAudio.length,
        )
      : 0;

  const avgNaturalnessPct =
    langNat.length > 0
      ? Math.round(langNat.reduce((acc, n) => acc + n.score, 0) / langNat.length)
      : 0;

  const avgRetentionPct =
    langCards.length > 0 ? Math.round(retentionSum / langCards.length) : 100;

  return {
    avgAuditorySpeed,
    avgLatencySec,
    avgComprehensionPct,
    avgNaturalnessPct,
    masteredCount,
    interferenceCount,
    dueCriticalCount,
    avgRetentionPct,
    interferenceBreakdown,
  };
}

export function getInterferenceLabelPt(category: InterferenceCategory): string {
  switch (category) {
    case 'fonetica':
      return 'Decodificação fonética';
    case 'estrutura':
      return 'Interferência estrutural (PT)';
    case 'falso_cognato':
      return 'Falso cognato';
    case 'vocabulario':
      return 'Colocação idiomática';
  }
}
