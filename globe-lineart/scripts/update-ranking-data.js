'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const API_BASE = 'https://www.volleyballworld.com/backend-api/api/trpc';
const OUTPUT_DIR = path.join(__dirname, '..', 'assets', 'data', 'rankings');
const MAX_TEAMS = 200;
const HISTORY_CONCURRENCY = 6;

async function fetchTrpc(procedure, input) {
	const url = new URL(`${API_BASE}/${procedure}`);
	url.searchParams.set('input', JSON.stringify(input));

	const response = await fetch(url, {
		headers: { Accept: 'application/json' },
		signal: AbortSignal.timeout(20000)
	});
	if (!response.ok) {
		throw new Error(`${procedure} returned HTTP ${response.status}`);
	}

	const payload = await response.json();
	if (payload.error) {
		throw new Error(`${procedure} returned an API error`);
	}

	const data = payload.result?.data;
	if (!data) {
		throw new Error(`${procedure} returned an invalid response`);
	}
	return data;
}

async function fetchRankings(gender) {
	const teams = [];
	let date = null;
	let cursor;

	while (teams.length < MAX_TEAMS) {
		const input = { gender };
		if (cursor !== undefined) input.cursor = cursor;
		const page = await fetchTrpc('volleyballRanking', input);
		if (!Array.isArray(page.teams)) {
			throw new Error(`No ${gender} teams in ranking response`);
		}

		date = page.date || date;
		teams.push(...page.teams);
		cursor = page.nextCursor;
		if (cursor == null || page.teams.length === 0) break;
	}

	return { date, teams: teams.slice(0, MAX_TEAMS) };
}

async function mapWithConcurrency(items, concurrency, callback) {
	let nextIndex = 0;
	const errors = [];
	const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
		while (nextIndex < items.length) {
			const index = nextIndex++;
			try {
				await callback(items[index]);
			} catch (error) {
				errors.push(error);
			}
		}
	});

	await Promise.all(workers);
	if (errors.length) {
		throw new Error(`Failed to download ${errors.length} team history file(s): ${errors[0].message}`);
	}
}

async function writeSnapshots(gender) {
	const rankings = await fetchRankings(gender);
	const rankingPath = path.join(OUTPUT_DIR, `${gender}.json`);
	const historyDir = path.join(OUTPUT_DIR, 'history', gender);
	await fs.mkdir(historyDir, { recursive: true });

	const teams = rankings.teams.filter(team => /^[A-Z0-9]{2,5}$/i.test(team.federationCode || ''));
	let previousTeams = [];
	try {
		const previousSnapshot = JSON.parse(await fs.readFile(rankingPath, 'utf8'));
		previousTeams = Array.isArray(previousSnapshot.teams) ? previousSnapshot.teams : [];
	} catch (error) {
		if (error.code !== 'ENOENT') throw error;
	}
	const previousByCode = new Map(
		previousTeams.map(team => [String(team.federationCode || '').toUpperCase(), team])
	);
	const snapshotDate = rankings.date || new Date().toISOString().slice(0, 10);

	await mapWithConcurrency(teams, HISTORY_CONCURRENCY, async team => {
		const federationCode = String(team.federationCode).toUpperCase();
		const history = await fetchTrpc('volleyballRankingHistory', { gender, federationCode });
		if (!Array.isArray(history.teamMatches)) {
			throw new Error(`No match history returned for ${gender}/${federationCode}`);
		}
		const matches = history.teamMatches
			.filter(match => match.homeCode === federationCode || match.awayCode === federationCode)
			.sort((a, b) => new Date(a.localDate) - new Date(b.localDate));
		const pointsHistory = matches.map(match => ({
			date: match.localDate,
			points: Number(match.homeCode === federationCode ? match.homePoints : match.awayPoints)
		})).filter(point => Number.isFinite(point.points));

		const latestMatch = matches[matches.length - 1];
		if (latestMatch) {
			const isHome = latestMatch.homeCode === federationCode;
			const scores = String(latestMatch.result || '').split('-').map(value => Number(value.trim()));
			const score = scores.length === 2
				? `${isHome ? scores[0] : scores[1]}-${isHome ? scores[1] : scores[0]}`
				: '';
			team.latestMatch = {
				date: latestMatch.localDate,
				eventName: latestMatch.eventName || '',
				opponent: isHome ? latestMatch.awayName : latestMatch.homeName,
				score,
				result: typeof latestMatch.isWin === 'boolean'
					? (latestMatch.isWin ? 'W' : 'L')
					: '',
				increment: Number(latestMatch.increment) || 0
			};
		} else {
			team.latestMatch = null;
		}
		team.pointsHistory = pointsHistory;

		const previousTeam = previousByCode.get(federationCode);
		const rankHistory = Array.isArray(previousTeam?.rankHistory)
			? [...previousTeam.rankHistory]
			: [];
		const rankObservation = {
			date: snapshotDate,
			rank: Number(team.displayRank || team.rank),
			points: Number(team.points)
		};
		const lastObservation = rankHistory[rankHistory.length - 1];
		if (lastObservation?.date === snapshotDate) {
			rankHistory[rankHistory.length - 1] = rankObservation;
		} else {
			rankHistory.push(rankObservation);
		}
		rankHistory.sort((a, b) => new Date(a.date) - new Date(b.date));
		team.rankHistory = rankHistory;

		await fs.writeFile(
			path.join(historyDir, `${federationCode}.json`),
			`${JSON.stringify({ teamMatches: history.teamMatches })}\n`
		);
	});

	await fs.writeFile(rankingPath, `${JSON.stringify(rankings)}\n`);
	console.log(`Wrote ${rankings.teams.length} ${gender} rankings and ${teams.length} histories (${rankings.date || 'date unknown'}).`);
}

async function main() {
	await fs.mkdir(OUTPUT_DIR, { recursive: true });
	for (const gender of ['women', 'men']) {
		await writeSnapshots(gender);
	}
}

main().catch(error => {
	console.error('Failed to update ranking snapshots:', error);
	process.exitCode = 1;
});
