// Makes the sample board. Team names are real and every price is made up.
// It sends data shaped like the two APIs through the same code the updater uses.
import { writeFile } from 'node:fs/promises';
import { findMarket, buildGame } from '../js/match.js';
import { readBook } from '../js/math.js';

const NAMES = ['DraftKings', 'FanDuel', 'BetMGM', 'Caesars', 'BetRivers', 'Bovada'];
// sport, away, home, start, away chance, away ask, home ask, dollars available, book disagreement
const G = [
  ['nba', 'Indiana Pacers', 'Miami Heat', '2026-12-29T00:30:00Z', .487, .45, .56, 4200, .004],
  ['nba', 'Sacramento Kings', 'Utah Jazz', '2026-12-29T02:00:00Z', .585, .56, .46, 2600, .005],
  ['nba', 'Orlando Magic', 'Brooklyn Nets', '2026-12-29T00:00:00Z', .632, .61, .40, 5100, .004],
  ['nba', 'Dallas Mavericks', 'Houston Rockets', '2026-12-29T01:00:00Z', .372, .37, .64, 9800, .003],
  ['nba', 'Memphis Grizzlies', 'Portland Trail Blazers', '2026-12-29T03:00:00Z', .553, .48, .53, 1900, .006],
  ['nba', 'Washington Wizards', 'Detroit Pistons', '2026-12-30T00:00:00Z', .215, .21, .80, 3300, .004],
  ['nba', 'Toronto Raptors', 'Philadelphia 76ers', '2026-12-30T00:30:00Z', .468, .44, .57, 90, .005],
  ['nfl', 'Tennessee Titans', 'Houston Texans', '2027-01-03T18:00:00Z', .262, .245, .76, 7400, .004],
  ['nfl', 'Atlanta Falcons', 'Carolina Panthers', '2027-01-03T18:00:00Z', .524, .50, .51, 6100, .05],
  ['nfl', 'Seattle Seahawks', 'Arizona Cardinals', '2027-01-03T21:25:00Z', .616, .59, .42, 8800, .005],
  ['nfl', 'Minnesota Vikings', 'Chicago Bears', '2027-01-03T18:00:00Z', .448, .45, .56, 12400, .004],
  ['nfl', 'New York Giants', 'Washington Commanders', '2027-01-04T01:20:00Z', .345, .34, .67, 15200, .003],
];
const games = G.map(([sport, away, home, start, p, askA, askH, usd, dis], n) => {
  const nick = (t) => (t.endsWith('Trail Blazers') ? 'Trail Blazers' : t.split(' ').pop());
  const game = { id: 'sample-' + n, commence_time: start, home_team: home, away_team: away,
    bookmakers: NAMES.map((title, i) => {
      const q = p + dis * [-1, .4, 0, 1, -.4, 0][i], cut = 1.043 + i * .002;
      return { title, markets: [{ key: 'h2h', outcomes: [{ name: away, price: +(1 / (q * cut)).toFixed(3) }, { name: home, price: +(1 / ((1 - q) * cut)).toFixed(3) }] }] };
    }) };
  const market = { sportsMarketType: 'moneyline', acceptingOrders: true, gameStartTime: start, outcomes: JSON.stringify([nick(away), nick(home)]),
    clobTokenIds: JSON.stringify([`s${n}a`, `s${n}h`]), feesEnabled: true, feeSchedule: { rate: .05 } };
  const book = (ask) => readBook({ asks: [{ price: ask, size: usd / ask }], bids: [{ price: ask - .01, size: 100 }] });
  const row = buildGame(game, findMarket(game, [market], sport), { [`s${n}a`]: book(askA), [`s${n}h`]: book(askH) }, sport);
  row.url = null;
  return row;
});
await writeFile('data/board.json', JSON.stringify({ sample: true, updated: '2026-12-28T17:00:00Z', games }));
console.log(games.length + ' sample games written');
