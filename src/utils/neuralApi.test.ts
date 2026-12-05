import test from 'node:test';
import assert from 'node:assert/strict';
import { formatApiError, resolveApiUrl } from './neuralApi';

test('resolveApiUrl keeps root-relative paths when VITE_API_BASE_URL is empty', () => {
  assert.equal(resolveApiUrl('/api/neural/auditory-scenario', ''), '/api/neural/auditory-scenario');
  assert.equal(resolveApiUrl('api/neural/output-challenge', '   '), '/api/neural/output-challenge');
});

test('resolveApiUrl strips trailing slashes from custom backend URL for GitHub Pages', () => {
  assert.equal(
    resolveApiUrl('/api/neural/auditory-scenario', 'https://sinapse-api.example.com///'),
    'https://sinapse-api.example.com/api/neural/auditory-scenario',
  );
  assert.equal(
    resolveApiUrl('api/health', 'https://sinapse-api.example.com'),
    'https://sinapse-api.example.com/api/health',
  );
});

test('formatApiError returns server JSON error message when present', () => {
  assert.equal(
    formatApiError({
      status: 429,
      contentType: 'application/json',
      payload: { error: 'Limite temporário atingido.' },
    }),
    'Limite temporário atingido.',
  );
});

test('formatApiError provides clear GitHub Pages guidance on static 404/405 HTML responses', () => {
  const msg = formatApiError({
    status: 405,
    contentType: 'text/html; charset=utf-8',
    payload: null,
    apiBaseUrl: '',
  });
  assert.match(msg, /GitHub Pages/i);
  assert.match(msg, /VITE_API_BASE_URL/);
});
