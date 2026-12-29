# Gap Board

Compares Polymarket prices with fair Vegas odds for NFL and NBA games, and rates the gaps that are left after fees. Games are listed by start time.

## Set it up (about 20 minutes, free, no coding)

1. **Get an odds key.** Sign up for the free plan at https://the-odds-api.com. The key arrives by email. Never paste it into a file on GitHub.
2. **Make a GitHub account** at https://github.com, then create a new **public** repository named `gap-board`.
3. **Upload the files.** On the new repository page, choose "uploading an existing file". Unzip the download, open the `gap-board` folder, select everything inside, and drag it in. Make sure the `.github` folder is included. Click "Commit changes".
4. **Turn on the website.** Go to Settings > Pages. Under "Source", pick **GitHub Actions**.
5. **Add your key.** Go to Settings > Secrets and variables > Actions > New repository secret. Name it `ODDS_API_KEY` and paste the key as the value.
6. **Run it once.** Go to the Actions tab > "Update the board" > Run workflow. When it turns green, your page is at `https://YOUR-USERNAME.github.io/gap-board/`.

A red X from before step 6 is expected, since the website was not turned on yet.

If the Actions tab shows no "Update the board", the `.github` folder did not upload. Choose Add file > Create new file, name it `.github/workflows/update.yml`, and paste in the contents of that file.

## How it works

1. Seven times a day, GitHub runs `scripts/update.js`. It gets odds from US sportsbooks and prices from Polymarket.
2. For each sportsbook, it turns the odds into chances and removes the sportsbook's cut. The middle number across the sportsbooks is the fair price.
3. It subtracts the Polymarket price from the fair price, then takes out Polymarket's fee: `0.05 x price x (1 - price)` per share.
4. It rules out gaps that fail a check: too little for sale, unsettled price, sportsbooks that disagree, or a gap so large it is probably news.
5. While someone has the page open, it checks Polymarket again every minute. If the price has moved 2 cents or more since the Vegas update, the gap is marked "Price moved".

## Stars

A gap gets one star for passing every rule, then one each for: a return of 3% or more after the fee, being cheaper than every sportsbook, $2,500 or more for sale, and a game within 24 hours. Gaps that fail a rule get none. The stars are a judgment call until the saved log has enough finished games to test them.

All the cutoffs are at the top of `js/math.js`.

## Track record

The first time a gap earns a star, the updater saves its price, fair price and star count to `data/log.json`. Those never change afterward. Once Polymarket settles the game, the next update fills in who won. `record.html` adds it all up as if the same amount had been bet on each one. Checking results uses no odds credits.

## Limits worth knowing

- It treats the sportsbook middle number as the truth. It isn't always.
- Removing the cut evenly from both teams is the simple method. It is less accurate for long shots, so those are marked.
- A tied NFL game settles differently on Polymarket than at most sportsbooks. Ties are rare and the board ignores them.
- Each update uses 2 credits. Seven a day is about 434 of the 500 free monthly credits, which leaves room for about 30 manual runs.

## Files

| File | What it does |
| --- | --- |
| `index.html` | The page |
| `js/math.js` | Odds math and the cutoffs |
| `js/match.js` | Finds the same game on both sites |
| `scripts/update.js` | Gets new odds |
| `scripts/sample.js` | Makes the sample board |
| `data/log.json` | Every gap it has flagged, and how it turned out |
| `record.html` | The track record page |
| `js/record.js` | Works out how the flagged gaps did |
| `test/` | Checks on the math, run before every update |
