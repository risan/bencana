import assert from 'node:assert/strict';
import test from 'node:test';
import { ranksOf, sumOf } from './disasters.js';

test('equal values share a rank', () => {
  assert.deepEqual(ranksOf([9, 5, 5, 1]), [1, 2, 2, 4]);
});

test('a sum has no doubtful numbers', () => {
  assert.deepEqual(sumOf([]), { victims: 0, injured: 0, homes: 0, light: 0 });
  assert.deepEqual(
    sumOf([
      { victims: null, injured: 2, homes: 3, light: 1 },
      { victims: 4, injured: 0, homes: null, light: 5 },
    ]),
    { victims: 4, injured: 2, homes: 3, light: 6 },
  );
});
