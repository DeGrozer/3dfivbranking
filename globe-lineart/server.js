'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');

const ROOT = __dirname;
const UPSTREAM_TRPC = 'https://www.volleyballworld.com/backend-api/api/trpc';
const MAX_RANKINGS = 200;
const CACHE_TTL_MS = 5 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 15000;
const rankingCache = new Map();
const rankingRequests = new Map();
const historyCache = new Map();

const contentTypes = {
	'.css': 'text/css; charset=utf-8',
	'.html': 'text/html; charset=utf-8',
	'.ico': 'image/x-icon',
	'.js': 'text/javascript; charset=utf-8',
	'.json': 'application/json; charset=utf-8',
	'.png': 'image/png',
	'.svg': 'image/svg+xml',
	'.ttf': 'font/ttf',
	'.woff': 'font/woff',
	'.woff2': 'font/woff2'
};

function sendJson(response, statusCode, payload) {
	response.writeHead(statusCode, {
		'Cache-Control': 'no-store',
		'Content-Type': 'application/json; charset=utf-8'
	});
	response.end(JSON.stringify(payload));
}

async function fetchTrpc(procedure, input) {
	const url = new URL(`${UPSTREAM_TRPC}/${procedure}`);
	url.searchParams.set('input', JSON.stringify(input));
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

	try {
		const response = await fetch(url, {
			headers: { Accept: 'application/json' },
			signal: controller.signal
		});
		if (!response.ok) {
			throw new Error(`Volleyball World API returned HTTP ${response.status}`);
		}

		const payload = await response.json();
		if (payload.error) {
			throw new Error('Volleyball World API returned an error');
		}

		const data = payload.result?.data;
		if (!data) {
			throw new Error('Volleyball World API returned an invalid response');
		}
		return data;
	} finally {
		clearTimeout(timeout);
	}
}

async function loadRankingPages(gender, count, force) {
	let cache = rankingCache.get(gender);
	if (force || !cache || Date.now() - cache.fetchedAt >= CACHE_TTL_MS) {
		cache = {
			date: null,
			teams: [],
			nextCursor: undefined,
			finished: false,
			fetchedAt: Date.now()
		};
		rankingCache.set(gender, cache);
	}

	while (!cache.finished && cache.teams.length < count) {
		const input = { gender };
		if (cache.nextCursor !== undefined) input.cursor = cache.nextCursor;

		const page = await fetchTrpc('volleyballRanking', input);
		if (!Array.isArray(page.teams)) {
			throw new Error('Volleyball World API returned no ranking teams');
		}

		cache.date = page.date || cache.date;
		cache.teams.push(...page.teams);
		cache.nextCursor = page.nextCursor;
		cache.finished = page.nextCursor == null || page.teams.length === 0;
		cache.fetchedAt = Date.now();
	}

	return {
		date: cache.date,
		teams: cache.teams.slice(0, count)
	};
}

async function getRankings(gender, count, force) {
	const previousRequest = rankingRequests.get(gender);
	const request = (previousRequest || Promise.resolve())
		.catch(() => {})
		.then(() => loadRankingPages(gender, count, force));
	rankingRequests.set(gender, request);

	try {
		return await request;
	} finally {
		if (rankingRequests.get(gender) === request) rankingRequests.delete(gender);
	}
}

async function handleRankings(url, response) {
	const gender = url.searchParams.get('gender');
	if (!['men', 'women'].includes(gender)) {
		sendJson(response, 400, { error: 'gender must be "men" or "women"' });
		return;
	}

	const countParam = url.searchParams.get('count');
	const parsedCount = countParam === null ? 200 : Number(countParam);
	if (!Number.isInteger(parsedCount) || parsedCount < 1) {
		sendJson(response, 400, { error: 'count must be a positive integer' });
		return;
	}

	try {
		sendJson(response, 200, await getRankings(gender, Math.min(parsedCount, MAX_RANKINGS), url.searchParams.get('force') === '1'));
	} catch (error) {
		console.error(`Failed to load ${gender} rankings:`, error);
		sendJson(response, error.name === 'AbortError' ? 504 : 502, {
			error: 'Failed to load rankings from Volleyball World'
		});
	}
}

async function handleRankingHistory(url, response) {
	const gender = url.searchParams.get('gender');
	const federationCode = String(url.searchParams.get('federationCode') || '').toUpperCase();
	if (!['men', 'women'].includes(gender) || !/^[A-Z0-9]{2,5}$/.test(federationCode)) {
		sendJson(response, 400, { error: 'valid gender and federationCode are required' });
		return;
	}

	const cacheKey = `${gender}:${federationCode}`;
	const cached = historyCache.get(cacheKey);
	if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
		sendJson(response, 200, { teamMatches: cached.teamMatches });
		return;
	}

	try {
		const data = await fetchTrpc('volleyballRankingHistory', { gender, federationCode });
		if (!Array.isArray(data.teamMatches)) {
			throw new Error('Volleyball World API returned no match history');
		}

		historyCache.set(cacheKey, { teamMatches: data.teamMatches, fetchedAt: Date.now() });
		sendJson(response, 200, { teamMatches: data.teamMatches });
	} catch (error) {
		console.error(`Failed to load ${gender} ranking history for ${federationCode}:`, error);
		sendJson(response, error.name === 'AbortError' ? 504 : 502, {
			error: 'Failed to load ranking history from Volleyball World'
		});
	}
}

async function serveStatic(url, request, response) {
	if (!['GET', 'HEAD'].includes(request.method)) {
		response.writeHead(405, { Allow: 'GET, HEAD' });
		response.end('Method not allowed');
		return;
	}

	let pathname;
	try {
		pathname = decodeURIComponent(url.pathname);
	} catch (error) {
		response.writeHead(400);
		response.end('Invalid path');
		return;
	}

	const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
	const filePath = path.resolve(ROOT, relativePath);
	const rootPrefix = `${ROOT}${path.sep}`.toLowerCase();
	if (filePath.toLowerCase() !== ROOT.toLowerCase() && !filePath.toLowerCase().startsWith(rootPrefix)) {
		response.writeHead(403);
		response.end('Forbidden');
		return;
	}

	try {
		const content = await fs.readFile(filePath);
		response.writeHead(200, {
			'Cache-Control': 'no-cache',
			'Content-Length': content.length,
			'Content-Type': contentTypes[path.extname(filePath).toLowerCase()] || 'application/octet-stream'
		});
		response.end(request.method === 'HEAD' ? undefined : content);
	} catch (error) {
		if (error.code !== 'ENOENT' && error.code !== 'EISDIR') {
			console.error(`Failed to serve ${pathname}:`, error);
			response.writeHead(500);
			response.end('Failed to read file');
			return;
		}
		response.writeHead(404);
		response.end('Not found');
	}
}

const server = http.createServer((request, response) => {
	let url;
	try {
		url = new URL(request.url, 'http://localhost');
	} catch (error) {
		response.writeHead(400);
		response.end('Invalid request URL');
		return;
	}

	if (url.pathname === '/api/rankings') {
		void handleRankings(url, response);
		return;
	}
	if (url.pathname === '/api/rankings/history') {
		void handleRankingHistory(url, response);
		return;
	}
	void serveStatic(url, request, response);
});

const port = Number(process.env.PORT) || 3000;
server.listen(port, '127.0.0.1', () => {
	console.log(`Volleyball rankings app listening at http://localhost:${port}`);
});
