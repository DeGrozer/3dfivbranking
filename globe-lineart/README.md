# FIVB World Ranking Globe

Interactive 3D globe visualization of FIVB Senior World Rankings for volleyball.

## Features

- Interactive 3D globe with D3.js orthographic projection
- Live data from official Volleyball World API
- Men's and Women's rankings toggle
- Country cards with rank, points, recent matches, and points trend chart
- Hover tooltips on sparkline to view historical points
- Unofficial FIVB ranking projection calculator using live Volleyball World scores

## Tech Stack

- D3.js v7
- TopoJSON
- Tailwind CSS
- Vanilla JavaScript

## Usage

```bash
git clone https://github.com/DeGrozer/volleyball-world-rankings.git
cd volleyball-world-rankings/globe-lineart
npx serve .
```

## Data Source

Rankings fetched from [Volleyball World](https://en.volleyballworld.com/) official API.

## Ranking calculator

The calculator is an independent projection tool, not an official FIVB service. It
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

Educational and personal use. Data sourced from FIVB.
