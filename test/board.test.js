import test from 'node:test';
import assert from 'node:assert/strict';
import { removeCut, toAmerican, feePerShare, readBook, judge, median, rate } from '../js/math.js';
import { sameTeam, findMarket, buildGame, bestSide } from '../js/match.js';

const near = (a, b, t = 1e-4) => assert.ok(Math.abs(a - b) < t, `${a} vs ${b}`);
const base = { ask: .54, bid: .53, depth: 1000, fair: .58, fairs: [.58, .58, .58, .58], feeRate: .05 };

test('-150 and +130 become a 58% fair chance', () => {
  const r = removeCut(1 + 100 / 150, 2.3); near(r.a, .5798); near(r.a + r.b, 1); near(r.cut, .0348);
});
test('decimal to American', () => { assert.equal(toAmerican(2.3), 130); assert.equal(toAmerican(1 + 100 / 150), -150); });
test('fee matches Polymarket table: 100 shares at 50c cost $1.25', () => near(feePerShare(.5, .05) * 100, 1.25));
test('median', () => { assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2, 3, 4]), 2.5); });
test('order book works in either sort order', () => {
  const asks = [{ price: '.46', size: '100' }, { price: '.47', size: '100' }, { price: '.60', size: '999' }], bids = [{ price: '.44', size: '5' }, { price: '.45', size: '5' }];
  for (const b of [{ asks, bids }, { asks: [...asks].reverse(), bids: [...bids].reverse() }]) { const q = readBook(b); assert.equal(q.ask, .46); assert.equal(q.bid, .45); near(q.depth, 93); }
  assert.equal(readBook({ asks: [], bids: [] }).ask, null);
});
test('each rule gives its own answer', () => {
  const s = (o, snap) => judge({ ...base, ...o }, snap).status;
  assert.equal(s({}), 'good'); near(judge(base).ret, .58 / (.54 + .05 * .54 * .46) - 1);
  assert.equal(s({ depth: 10 }), 'thin'); assert.equal(s({ depth: null }), 'thin'); assert.equal(s({ bid: .40 }), 'wide');
  assert.equal(s({ fair: .53 }), 'none'); assert.equal(s({ fair: .545 }), 'fee'); assert.equal(s({ fair: .56 }), 'small');
  assert.equal(s({ fairs: [.58] }), 'few'); assert.equal(s({ fairs: [.54, .58, .58, .62] }), 'split');
  assert.equal(s({ fair: .65 }), 'check'); assert.equal(s({ ask: .08, bid: .07, fair: .088 }), 'longshot');
  assert.equal(s({}, .56), 'moved'); assert.equal(s({ ask: null }), 'noprice');
});
test('team names', () => {
  assert.ok(sameTeam('Portland Trail Blazers', 'Trail Blazers')); assert.ok(sameTeam('Philadelphia 76ers', '76ers'));
  assert.ok(!sameTeam('Brooklyn Nets', 'ets')); assert.ok(!sameTeam('New York Jets', 'Nets')); assert.ok(!sameTeam('New York Jets', ''));
});
const mk = (t, o = ['Jets', 'Bills']) => ({ sportsMarketType: 'moneyline', outcomes: JSON.stringify(o), clobTokenIds: '["x","y"]', gameStartTime: t, feeSchedule: { rate: .05 }, events: [{ slug: 'nfl-nyj-buf' }] });
const game = { id: '1', commence_time: '2027-01-10T18:00:00Z', home_team: 'Buffalo Bills', away_team: 'New York Jets',
  bookmakers: [1, 2, 3, 4].map((i) => ({ title: 'B' + i, markets: [{ key: 'h2h', outcomes: [{ name: 'Buffalo Bills', price: 1.5 }, { name: 'New York Jets', price: 2.7 }] }] })) };
test('NFL game listed at midnight still matches, a game a week later does not', () => {
  assert.ok(findMarket(game, [mk('2027-01-10 05:00:00+00')], 'nfl')); assert.equal(findMarket(game, [mk('2027-01-17 18:00:00+00')], 'nfl'), null);
});
test('NBA back-to-back picks the right night', () => {
  const g = { ...game, commence_time: '2027-01-11T00:00:00Z' }, a = mk('2027-01-10 00:00:00+00'), b = mk('2027-01-11 00:00:00+00');
  assert.equal(findMarket(g, [a, b], 'nba'), b); assert.equal(findMarket(g, [a], 'nba'), null);
});
test('prices land on the right team whichever order Polymarket lists them', () => {
  for (const o of [['Jets', 'Bills'], ['Bills', 'Jets']]) {
    const m = mk('2027-01-10 05:00:00+00', o), q = { x: { ask: .3, bid: .29, depth: 900 }, y: { ask: .71, bid: .7, depth: 900 } };
    const row = buildGame(game, m, q, 'nfl');
    assert.equal(row.sides.find((s) => s.short === o[0]).ask, .3); near(row.sides[0].fair + row.sides[1].fair, 1);
  }
  const best = bestSide(buildGame(game, mk('2027-01-10 05:00:00+00'), { x: { ask: .34, bid: .33, depth: 900 }, y: { ask: .68, bid: .67, depth: 900 } }, 'nfl'));
  assert.equal(best.team, 'New York Jets');
});

test('stars: one per check, none when a rule fails', () => {
  const s = (o, h = 5) => { const x = { ...base, ...o }; return rate({ ...x, ...judge(x) }, h).stars; };
  assert.equal(s({ depth: 3000 }), 5); assert.equal(s({}), 4); assert.equal(s({ depth: 3000 }, 72), 4);
  assert.equal(s({ fairs: [.545, .58, .58, .59], depth: 3000 }), 4); assert.equal(s({ fair: .567, fairs: [.545, .567, .567, .57] }, 72), 1);
  assert.equal(s({ depth: 10 }), 0); assert.equal(s({ fair: .65, depth: 9000 }), 0);
});
test('odds older than 15 hours get no stars', () => {
  const g = buildGame({ ...game, commence_time: '2027-01-10T18:00:00Z' }, mk('2027-01-10 05:00:00+00'), { x: { ask: .33, bid: .32, depth: 900 }, y: { ask: .68, bid: .67, depth: 900 } }, 'nfl');
  const now = Date.parse('2027-01-10T12:00:00Z');
  assert.ok(bestSide(g, {}, now, now).stars > 0); const old = bestSide(g, {}, now - 16 * 3600e3, now); assert.equal(old.status, 'old'); assert.equal(old.stars, 0);
});
