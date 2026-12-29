import test from 'node:test';
import assert from 'node:assert/strict';
import { settled, profit, summarize } from '../js/record.js';

const m = (prices, closed = true) => ({ closed, clobTokenIds: '["x","y"]', outcomePrices: JSON.stringify(prices) });
test('reads the result for the right team', () => {
  assert.equal(settled(m(['1', '0']), 'x'), 1); assert.equal(settled(m(['1', '0']), 'y'), 0); assert.equal(settled(m(['0.5', '0.5']), 'y'), .5);
});
test('waits when the game is not settled or not found', () => {
  assert.equal(settled(m(['1', '0'], false), 'x'), null); assert.equal(settled(m(['0.97', '0.03']), 'x'), null);
  assert.equal(settled(m(['1', '0']), 'z'), null); assert.equal(settled(undefined, 'x'), null); assert.equal(settled({ closed: true, clobTokenIds: '["x","y"]' }, 'x'), null);
});
test('profit includes the fee, and a loss costs the whole bet', () => {
  assert.ok(Math.abs(profit({ paid: 1, price: .5, feeRate: .05 }) - (1 / .5125 - 1)) < 1e-9); assert.equal(profit({ paid: 0, price: .5 }), -1);
});
test('summary leaves unfinished games out of the results', () => {
  const x = { price: .5, fair: .55, lastFair: .57, flagged: 'a', lastSeen: 'b', stars: 3 };
  const s = summarize([{ ...x, paid: 1 }, { ...x, paid: 0, lastFair: .54 }, { ...x, lastSeen: 'a' }]);
  assert.equal(s.flagged, 3); assert.equal(s.done, 2); assert.equal(s.won, 1); assert.equal(s.lost, 1); assert.ok(Math.abs(s.expected - 1.1) < 1e-9);
  assert.equal(s.seenAgain, 2); assert.equal(s.movedToward, 1); assert.equal(summarize([]).average, null);
});
