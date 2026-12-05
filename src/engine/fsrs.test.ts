import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MS_PER_DAY,
  computeCognitiveDiagnostics,
  formatFsrsIntervalPt,
  fsrsOptimalIntervalDays,
  fsrsRetrievability,
  getSortedFsrsQueue,
  ingestCognitiveGaps,
  previewFsrsIntervals,
  reviewFsrsCard,
} from './fsrs';
import { createInitialNeuralState } from '../utils/neuralStorage';

test('FSRS v4.5 power-law retrievability equals exactly 90% when elapsed === stability', () => {
  const r0 = fsrsRetrievability(0, 5);
  assert.equal(r0, 1);

  const rAtS = fsrsRetrievability(5, 5);
  assert.ok(Math.abs(rAtS - 0.9) < 0.0001, `Expected 0.90, got ${rAtS}`);

  const opt = fsrsOptimalIntervalDays(5, 0.9);
  assert.ok(Math.abs(opt - 5) < 0.001, `Expected optimal interval ~5d, got ${opt}`);
});

test('FSRS review scales stability monotonically across ratings 1..4 and clamps difficulty [1,10]', () => {
  const now = 1_750_000_000_000;
  const state = createInitialNeuralState(now);
  const card = state.fsrsQueue[0];

  const r1 = reviewFsrsCard(card, 1, now);
  const r2 = reviewFsrsCard(card, 2, now);
  const r3 = reviewFsrsCard(card, 3, now);
  const r4 = reviewFsrsCard(card, 4, now);

  assert.equal(r1.reps, 0);
  assert.equal(r1.lapses, card.lapses + 1);
  assert.ok(r1.stability < r2.stability);
  assert.ok(r2.stability < r3.stability);
  assert.ok(r3.stability < r4.stability);

  for (const r of [r1, r2, r3, r4]) {
    assert.ok(r.difficulty >= 1 && r.difficulty <= 10);
  }

  const previews = previewFsrsIntervals(card, now);
  assert.ok(previews[1].includes('min'));
  assert.equal(formatFsrsIntervalPt(1.0), '1 dia');
});

test('ingestCognitiveGaps inserts new errors into critical queue and penalizes repeated errors', () => {
  const now = 1_750_000_000_000;
  const state = createInitialNeuralState(now);

  const afterNew = ingestCognitiveGaps(
    state.fsrsQueue,
    [
      {
        chunk: 'out of the blue',
        contextPt: 'Cancelamento repentino no balcão',
        interferenceType: 'fonetica',
        explanationPt: 'Velocidade de redução sonora',
      },
    ],
    'en',
    'Aeroporto',
    now,
  );

  assert.equal(afterNew.length, state.fsrsQueue.length + 1);
  const added = afterNew.find((c) => c.chunk === 'out of the blue');
  assert.ok(added);
  assert.equal(added.reps, 0);
  assert.ok(added.intervalDays < 0.05);

  // Repeating an already mastered chunk triggers a lapse
  const afterRepeat = ingestCognitiveGaps(
    afterNew,
    [
      {
        chunk: 'narrow down',
        contextPt: 'Novo erro em reunião',
        interferenceType: 'vocabulario',
        explanationPt: 'Falha ao resgatar sob pressão',
      },
    ],
    'en',
    'Negociação',
    now + MS_PER_DAY,
  );
  const repeated = afterRepeat.find((c) => c.chunk === 'narrow down');
  assert.ok(repeated);
  assert.equal(repeated.reps, 0);
  assert.ok(repeated.stability < 12.4);
});

test('getSortedFsrsQueue prioritizes due/low-retention gaps and diagnostics summarizes state', () => {
  const now = 1_750_000_000_000;
  const state = createInitialNeuralState(now);
  const sorted = getSortedFsrsQueue(state.fsrsQueue, 'en', now);
  assert.equal(sorted.length, 3);
  assert.equal(sorted[0].isDue, true);

  const diag = computeCognitiveDiagnostics(state, now);
  assert.equal(diag.masteredCount, 1);
  assert.equal(diag.interferenceCount, 2);
  assert.ok(diag.avgComprehensionPct > 0);
  assert.ok(diag.avgNaturalnessPct > 0);
});
