import { MS_PER_DAY, MS_PER_HOUR } from '../engine/fsrs';
import type { NeuralAppState } from '../types/neural';

export const NEURAL_STORAGE_KEY = 'sinapse_neural_simulator_v2';

export function createInitialNeuralState(nowMs: number = Date.now()): NeuralAppState {
  return {
    language: 'en',
    level: 'intermediario',
    fsrsQueue: [
      {
        id: 'seed-en-1',
        language: 'en',
        chunk: 'caught off guard',
        originContextPt: 'Atendente anunciou troca de portão sem aviso prévio no aeroporto.',
        originDomain: 'Aeroporto',
        interferenceType: 'fonetica',
        explanationPt: 'Ligação sonora rápida "caught-off" soa como uma única palavra para ouvidos de PT-BR.',
        stability: 0.45,
        difficulty: 6.4,
        intervalDays: 0.45,
        reps: 1,
        lapses: 1,
        createdAt: nowMs - 2 * MS_PER_DAY,
        lastReviewedAt: nowMs - 22 * MS_PER_HOUR,
        nextReviewAt: nowMs - 2 * MS_PER_HOUR,
        lastRating: 2,
      },
      {
        id: 'seed-en-2',
        language: 'en',
        chunk: 'make up for',
        originContextPt: 'Negociação de compensação após atraso na entrega de um protótipo.',
        originDomain: 'Negociação',
        interferenceType: 'estrutura',
        explanationPt: 'Falantes de português tendem a usar "compensate the delay" em vez do phrasal chunk natural "make up for".',
        stability: 1.2,
        difficulty: 5.8,
        intervalDays: 1.2,
        reps: 2,
        lapses: 0,
        createdAt: nowMs - 4 * MS_PER_DAY,
        lastReviewedAt: nowMs - 36 * MS_PER_HOUR,
        nextReviewAt: nowMs - 4 * MS_PER_HOUR,
        lastRating: 3,
      },
      {
        id: 'seed-en-3',
        language: 'en',
        chunk: 'narrow down',
        originContextPt: 'Definição de escopo crítico antes de apresentar ao cliente.',
        originDomain: 'Trabalho',
        interferenceType: 'vocabulario',
        explanationPt: 'Afunilar opções de forma direta sem traduzir "diminuir a lista".',
        stability: 12.4,
        difficulty: 3.9,
        intervalDays: 12.4,
        reps: 4,
        lapses: 0,
        createdAt: nowMs - 14 * MS_PER_DAY,
        lastReviewedAt: nowMs - 24 * MS_PER_HOUR,
        nextReviewAt: nowMs + 11 * MS_PER_DAY,
        lastRating: 4,
      },
      {
        id: 'seed-es-1',
        language: 'es',
        chunk: 'dar por hecho',
        originContextPt: 'Discussão sobre entrega de bagagem extraviada no balcão em Madri.',
        originDomain: 'Aeroporto',
        interferenceType: 'estrutura',
        explanationPt: 'Substitui a tradução literal do português "tomar como certo" por uma estrutura idiomática natural.',
        stability: 0.5,
        difficulty: 6.1,
        intervalDays: 0.5,
        reps: 1,
        lapses: 1,
        createdAt: nowMs - 2 * MS_PER_DAY,
        lastReviewedAt: nowMs - 18 * MS_PER_HOUR,
        nextReviewAt: nowMs - 1 * MS_PER_HOUR,
        lastRating: 2,
      },
      {
        id: 'seed-es-2',
        language: 'es',
        chunk: 'echar una mano',
        originContextPt: 'Pedido urgente de auxílio na estação ferroviária.',
        originDomain: 'Transporte',
        interferenceType: 'falso_cognato',
        explanationPt: 'Evita o erro de traduzir literalmente "dar uma mãozinha" de forma artificial.',
        stability: 9.8,
        difficulty: 4.1,
        intervalDays: 9.8,
        reps: 3,
        lapses: 0,
        createdAt: nowMs - 10 * MS_PER_DAY,
        lastReviewedAt: nowMs - 20 * MS_PER_HOUR,
        nextReviewAt: nowMs + 9 * MS_PER_DAY,
        lastRating: 3,
      },
    ],
    auditoryHistory: [
      {
        id: 'aud-seed-1',
        language: 'en',
        timestamp: nowMs - 26 * MS_PER_HOUR,
        domain: 'Aeroporto',
        playbackSpeed: 0.8,
        listenCount: 3,
        latencySec: 18.4,
        comprehensionScore: 74,
        decodedWordRatio: 71,
      },
      {
        id: 'aud-seed-2',
        language: 'en',
        timestamp: nowMs - 12 * MS_PER_HOUR,
        domain: 'Negociação',
        playbackSpeed: 1.0,
        listenCount: 2,
        latencySec: 14.2,
        comprehensionScore: 86,
        decodedWordRatio: 84,
      },
      {
        id: 'aud-seed-3',
        language: 'es',
        timestamp: nowMs - 18 * MS_PER_HOUR,
        domain: 'Aeroporto',
        playbackSpeed: 1.0,
        listenCount: 2,
        latencySec: 15.6,
        comprehensionScore: 81,
        decodedWordRatio: 79,
      },
    ],
    correctedErrors: [
      {
        id: 'err-seed-1',
        language: 'en',
        timestamp: nowMs - 14 * MS_PER_HOUR,
        source: 'production',
        domain: 'Negociação',
        interferenceType: 'estrutura',
        originalInput: 'I want to compensate the delay giving a discount.',
        nativeForm: 'To make up for the delay, we can knock 15% off this invoice.',
        explanationPt: 'Transferência direta do português ("compensar o atraso dando..."); nativos preferem "make up for" + verbo concreto.',
        score: 72,
      },
      {
        id: 'err-seed-2',
        language: 'es',
        timestamp: nowMs - 16 * MS_PER_HOUR,
        source: 'production',
        domain: 'Aeroporto',
        interferenceType: 'falso_cognato',
        originalInput: 'Voy a procurar mi maleta en el balcón.',
        nativeForm: 'Voy a buscar mi maleta en el mostrador.',
        explanationPt: 'Falsos cognatos clássicos do português: "procurar" (tentar) vs "buscar", e "balcón" (sacada) vs "mostrador" (balcão).',
        score: 68,
      },
    ],
    naturalnessHistory: [
      { timestamp: nowMs - 24 * MS_PER_HOUR, language: 'en', score: 72 },
      { timestamp: nowMs - 12 * MS_PER_HOUR, language: 'en', score: 84 },
      { timestamp: nowMs - 16 * MS_PER_HOUR, language: 'es', score: 68 },
    ],
  };
}

export function loadNeuralState(): NeuralAppState {
  if (typeof window === 'undefined') return createInitialNeuralState();
  try {
    const raw = window.localStorage.getItem(NEURAL_STORAGE_KEY);
    if (!raw) return createInitialNeuralState();
    const parsed = JSON.parse(raw) as Partial<NeuralAppState>;
    const fallback = createInitialNeuralState();
    return {
      ...fallback,
      ...parsed,
      fsrsQueue: Array.isArray(parsed.fsrsQueue) ? parsed.fsrsQueue : fallback.fsrsQueue,
      auditoryHistory: Array.isArray(parsed.auditoryHistory)
        ? parsed.auditoryHistory
        : fallback.auditoryHistory,
      correctedErrors: Array.isArray(parsed.correctedErrors)
        ? parsed.correctedErrors
        : fallback.correctedErrors,
      naturalnessHistory: Array.isArray(parsed.naturalnessHistory)
        ? parsed.naturalnessHistory
        : fallback.naturalnessHistory,
    };
  } catch {
    return createInitialNeuralState();
  }
}

export function saveNeuralState(state: NeuralAppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NEURAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}
