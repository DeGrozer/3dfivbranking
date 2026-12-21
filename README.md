# Volleyball World Rankings Globe

A fan-made web app for exploring national-team volleyball rankings through an interactive globe, standings, match history, and ranking projections.

> Built with curiosity, a questionable amount of code, and an unreasonable amount of love for volleyball. 🏐

## Features

- Interactive globe with drag, rotate, and zoom controls
- Men’s and women’s national-team rankings
- Searchable standings with team details
- Match history and ranking-points charts
- Rank-versus-points explorer with filters
- Ranking-point projection calculator
- Static ranking snapshots for GitHub Pages
- Responsive desktop and mobile layouts

## Tech Stack

- HTML, CSS, and vanilla JavaScript
- D3.js and TopoJSON
- Three.js
- Tailwind CSS
- Node.js
- Volleyball World ranking and match data

## Project Structure

The app is organized by page, styling, and JavaScript modules. Ranking snapshots and match histories are stored in `assets/data/`; the refresh script lives in `scripts/`.

```text
globe-lineart/
├── index.html
├── rankings.html
├── ranking-comparison.html
├── calculator.html
├── test-api.html
├── server.js
├── main.js
├── style.css
├── world-110m.json
├── tailwind.config.js
├── README.md
├── assets/
│   └── data/
│       ├── world-110m.json
│       └── rankings/
│           ├── men.json
│           ├── women.json
│           └── history/
│               ├── men/
│               └── women/
├── config/
│   ├── api.js
│   └── constants.js
├── css/
│   ├── calculator.css
│   ├── ranking-comparison.css
│   ├── rankings.css
│   ├── style.css
│   ├── tailwind.css
│   └── tailwind.input.css
├── js/
│   ├── app.js
│   ├── data-loader.js
│   ├── globe-renderer.js
│   ├── ranking-analytics.js
│   ├── ranking-calculator.js
│   ├── ranking-comparison.js
│   ├── ranking-fetcher.js
│   └── rankings-page.js
├── scripts/
│   └── update-ranking-data.js
└── src/
    ├── index.html
    ├── assets/
    ├── css/
    ├── font/
    └── js/
```

## Quick Start

**Requirements:** Node.js 20 or newer and a modern web browser.

From the project directory, start the local server:

```bash
node server.js
```

Open [http://localhost:3000](http://localhost:3000).

## Update Ranking Data

To download fresh ranking snapshots and team match histories:

```bash
node scripts/update-ranking-data.js
```

The app also uses GitHub Actions to refresh snapshots automatically. The data refresh requires an internet connection and access to the Volleyball World API.

## Pages

| Page | Description |
|---|---|
| `index.html` | Interactive rankings globe |
| `rankings.html` | National-team standings and match details |
| `ranking-comparison.html` | Rank-versus-points explorer |
| `calculator.html` | Ranking-point projection calculator |
| `test-api.html` | API testing page |

## Data and Disclaimer

Ranking and match data are sourced from [Volleyball World](https://www.volleyballworld.com/). Historical records only include snapshots saved by this project.

This is an independent fan project and is not affiliated with or endorsed by FIVB or Volleyball World. Calculator results are projections, not official rankings.

## About This First Version

*"For all men begin, as we have said, by wondering."* — Aristotle, *Metaphysics*

A little curiosity project of mine: I made this to explore volleyball rankings in a more visual and hands-on way. It's still a work in progress, and I hope to keep tinkering with it, learning along the way, and making it better over time.

Made with curiosity, code, and love for the game. 🏐

## Author

Jan Andrew R. Barte · [GitHub](https://github.com/DeGrozer)

## Usage

For educational and personal use. Ranking data, match records, and third-party assets remain the property of their respective owners.
