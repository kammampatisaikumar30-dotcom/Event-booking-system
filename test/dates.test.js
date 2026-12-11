import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayBound } from '../src/dates.js';

test('dayBound returns local start and end ISO strings', () => {
  assert.equal(dayBound(''), '');
  assert.equal(dayBound('', true), '');

  const start = new Date(2026, 0, 15, 0, 0, 0, 0).toISOString();
  const end = new Date(2026, 0, 15, 23, 59, 59, 999).toISOString();
  assert.equal(dayBound('2026-01-15'), start);
  assert.equal(dayBound('2026-01-15', true), end);
});
