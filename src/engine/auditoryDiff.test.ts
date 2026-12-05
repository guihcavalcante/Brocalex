import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAuditoryTokenDiff } from './auditoryDiff';

test('computeAuditoryTokenDiff highlights decoded vs missed words accurately', () => {
  const res = computeAuditoryTokenDiff(
    'Your connecting flight has been moved to gate fourteen immediately.',
    'connecting flight moved gate fourteen',
  );

  assert.ok(res.decodedRatio >= 50 && res.decodedRatio <= 60);
  assert.ok(res.missedWords.includes('immediately'));
  assert.ok(res.tokens.some((t) => t.normalized === 'connecting' && t.decoded));
  assert.ok(res.tokens.some((t) => t.normalized === 'immediately' && !t.decoded));
});

test('computeAuditoryTokenDiff tolerates minor accents and punctuation in Spanish', () => {
  const res = computeAuditoryTokenDiff(
    '¿Podría confirmar si su maleta facturada llegó al mostrador?',
    'podria confirmar si su maleta facturada llego al mostrador',
  );
  assert.equal(res.decodedRatio, 100);
  assert.equal(res.missedWords.length, 0);
});
