# Volleyball World Rankings Globe

Interactive volleyball national-team rankings and 3D globe visualization using data published by Volleyball World.

## Features

- Interactive 3D globe with D3.js orthographic projection
- Live data from official Volleyball World API
- Men's and Women's rankings toggle
- Rank-versus-points explorer with date and confederation filters
- Country cards with rank, points, recent matches, and points trend chart
- Hover tooltips on sparkline to view historical points
- Non-official ranking projection calculator based on Volleyball World match scores

## Tech Stack

- D3.js v7
- TopoJSON
- Tailwind CSS
- Vanilla JavaScript

## Usage

```bash
git clone https://github.com/DeGrozer/volleyball-world-rankings.git
cd volleyball-world-rankings/globe-lineart
node scripts/update-ranking-data.js
node server.js
```

Node.js 20 or newer is required. The data script downloads ranking and match-history snapshots;
the local server only serves the static app and snapshots.

## GitHub Pages

The app uses static JSON snapshots so it can run on GitHub Pages without a hosted Node server.
The `Update ranking data` GitHub Actions workflow refreshes the snapshots daily and on manual
dispatch. After pushing this workflow to the default branch, run it once from the Actions tab
to publish the first snapshot. Rankings refresh daily; match histories are bundled by team.

Tailwind utility styles are precompiled locally, so the app does not load the
Tailwind Play CDN. To regenerate the stylesheet after changing utility classes:

```bash
npx --yes tailwindcss@3.4.17 -c tailwind.config.js -i css/tailwind.input.css -o css/tailwind.css --minify
```

## Data Source

Rankings and match histories are fetched from [Volleyball World](https://www.volleyballworld.com/)'s
tRPC API by the data-update script, then served as same-origin JSON files.

## Ranking calculator

The calculator is an independent projection tool, not an official Volleyball World or FIVB service. It
implements the published six-outcome model and calculates the transfer as:

```text
World Ranking points = Match Weight Factor × (actual Set Score Variant − Expected Match Result) ÷ 8
```

The factor of 8 is part of the published point-transfer calculation as well as
the strength-difference probability model. FIVB may produce different final results because it
controls match eligibility, historical data, exceptions and publication timing.

## Author

Jan Andrew R. Barte

## License

Educational and personal use. Ranking and match data are sourced from Volleyball World.
