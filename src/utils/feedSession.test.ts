import test from 'node:test';
import assert from 'node:assert/strict';
import { createRefreshedFeedOrder } from './feedSession';
import type { RankedVideo } from './recommendations';

const fixture: RankedVideo[] = [
  { video: { id: 'a' } as RankedVideo['video'], score: 100, reason: '' },
  { video: { id: 'b' } as RankedVideo['video'], score: 95, reason: '' },
  { video: { id: 'c' } as RankedVideo['video'], score: 90, reason: '' },
  { video: { id: 'd' } as RankedVideo['video'], score: 85, reason: '' },
];

test('initial feed keeps recommendation order', () => {
  assert.deepEqual(createRefreshedFeedOrder(fixture, new Set(), 0), fixture);
});

test('refresh prioritizes unseen videos and preserves every eligible item', () => {
  const result = createRefreshedFeedOrder(fixture, new Set(['a', 'b']), 42);
  assert.deepEqual(new Set(result.map((item) => item.video.id)), new Set(['a', 'b', 'c', 'd']));
  assert.ok(result.findIndex((item) => item.video.id === 'c') < result.findIndex((item) => item.video.id === 'a'));
});

test('refresh order is deterministic for a given seed', () => {
  const first = createRefreshedFeedOrder(fixture, new Set(['a']), 7).map((item) => item.video.id);
  const second = createRefreshedFeedOrder(fixture, new Set(['a']), 7).map((item) => item.video.id);
  assert.deepEqual(first, second);
});
