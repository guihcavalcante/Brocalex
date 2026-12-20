import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getStarterAuditoryScenario,
  getStarterProductionChallenge,
  getWarmupChunks,
} from './starterScenarios';

test('getStarterAuditoryScenario returns instant scenario matching language and chosen topic', () => {
  const enAirport = getStarterAuditoryScenario('en', 'intermediario', 'aeroporto');
  assert.equal(enAirport.language, 'en');
  assert.match(enAirport.domain, /Aeroporto/i);
  assert.ok(enAirport.nativeTranscript.length > 30);

  const esWork = getStarterAuditoryScenario('es', 'avancado', 'trabalho');
  assert.equal(esWork.language, 'es');
  assert.equal(esWork.level, 'avancado');
  assert.match(esWork.domain, /Trabalho/i);
});

test('getStarterProductionChallenge always provides exactly 3 mandatory anchors', () => {
  const enChallenge = getStarterProductionChallenge('en', 'intermediario', 'trabalho');
  assert.equal(enChallenge.language, 'en');
  assert.equal(enChallenge.anchors.length, 3);

  const esChallenge = getStarterProductionChallenge('es', 'iniciante', 'cafe');
  assert.equal(esChallenge.language, 'es');
  assert.equal(esChallenge.anchors.length, 3);
});

test('getWarmupChunks returns non-empty native expressions for both English and Spanish', () => {
  assert.ok(getWarmupChunks('en').length >= 3);
  assert.ok(getWarmupChunks('es').length >= 3);
});
