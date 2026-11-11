(function() {
	const RESULT_MAP = [
		{ key: '3-0', label: 'A wins 3-0', rA: 2, rB: -2 },
		{ key: '3-1', label: 'A wins 3-1', rA: 1.5, rB: -1.5 },
		{ key: '3-2', label: 'A wins 3-2', rA: 1, rB: -1 },
		{ key: '2-3', label: 'B wins 3-2', rA: -1, rB: 1 },
		{ key: '1-3', label: 'B wins 3-1', rA: -1.5, rB: 1.5 },
		{ key: '0-3', label: 'B wins 3-0', rA: -2, rB: 2 }
	];

	const CUT_POINTS = [-1.06, -0.394, 0, 0.394, 1.06];
	const TOURNAMENT_WEIGHTS = {
		vnl: 40,
		olympics: 50,
		'world-championship': 45,
		'world-cup-oqt': 35,
		continental: 35,
		'challenger-cup': 20,
		'continental-qualification': 17.5,
		'annual-continental': 10
	};

	const state = {
		gender: 'women',
		tournament: 'vnl',
		rankings: [],
		selectedOutcomeKey: '3-0',
		matchups: [],
		matchupResults: [],
		extraMatchesCount: 0,
		hasCalculated: false,
		teamAName: '',
		teamBName: '',
		projectedStandings: null,
		matchStats: new Map()
	};

	const els = {
		gender: document.getElementById('genderSelect'),
		tournament: document.getElementById('tournamentSelect'),
		customKWrap: document.getElementById('customKWrap'),
		customKInput: document.getElementById('customKInput'),
		teamA: document.getElementById('teamASelect'),
		teamB: document.getElementById('teamBSelect'),
		outcomeSelect: document.getElementById('outcomeSelect'),
		calculateBtn: document.getElementById('calculateBtn'),
		teamAFlagStage: document.getElementById('teamAFlagStage'),
		teamAResultStage: document.getElementById('teamAResultStage'),
		teamBFlagStage: document.getElementById('teamBFlagStage'),
		teamBResultStage: document.getElementById('teamBResultStage'),
		rankingStage: document.getElementById('rankingStage'),
		selectedOutcomeLabel: document.getElementById('selectedOutcomeLabel'),
		cardsRow: document.getElementById('cardsRow'),
		resultDisclaimer: document.getElementById('resultDisclaimer'),
		extraMatchCards: document.getElementById('extraMatchCards'),
		projectionResults: document.getElementById('projectionResults'),
		extraMatches: document.getElementById('extraMatches'),
		addMatchBtn: document.getElementById('addMatchBtn'),
		howHelp: document.getElementById('howHelp'),
		howHelpBtn: document.getElementById('howHelpBtn'),
		calculatorTutorial: document.getElementById('calculatorTutorial'),
		tutorialStep: document.getElementById('tutorialStep'),
		tutorialTitle: document.getElementById('tutorialTitle'),
		tutorialText: document.getElementById('tutorialText'),
		tutorialBack: document.getElementById('tutorialBack'),
		tutorialNext: document.getElementById('tutorialNext'),
		tutorialSkip: document.getElementById('tutorialSkip'),
		methodInfoBtn: document.getElementById('methodInfoBtn'),
		methodModal: document.getElementById('methodModal'),
		closeMethodBtn: document.getElementById('closeMethodBtn'),
		methodModalTitle: document.getElementById('methodModalTitle'),
		methodModalIntro: document.getElementById('methodModalIntro'),
		methodWeight: document.getElementById('methodWeight'),
		projectedTableModal: document.getElementById('projectedTableModal'),
		closeProjectedTableBtn: document.getElementById('closeProjectedTableBtn'),
		projectedTableTitle: document.getElementById('projectedTableTitle'),
		projectedTableContent: document.getElementById('projectedTableContent'),
		toRankings: document.getElementById('toRankings'),
		toGlobe: document.getElementById('toGlobe')
	};

	function updateCalculateVisibility() {
		if (!els.calculateBtn) return;
		els.calculateBtn.classList.add('hidden');
	}

	if (els.closeProjectedTableBtn) els.closeProjectedTableBtn.addEventListener('click', closeProjectedTableModal);
	if (els.projectedTableModal) {
		els.projectedTableModal.addEventListener('click', (event) => {
			if (event.target.closest('[data-close-projected-table]')) closeProjectedTableModal();
		});
	}

	function parseParams() {
		const params = new URLSearchParams(window.location.search);
		const gender = params.get('gender');
		const tournament = params.get('tournament');

		state.gender = gender === 'men' ? 'men' : 'women';
		if (tournament === 'worldcup') {
			state.tournament = 'world-cup-oqt';
		} else if (TOURNAMENT_WEIGHTS[tournament] || tournament === 'custom') {
			state.tournament = tournament;
		} else {
			state.tournament = 'vnl';
		}
	}

	function updateContextLinks() {
		const params = new URLSearchParams();
		params.set('gender', state.gender);
		if (state.tournament) params.set('tournament', state.tournament);
		if (els.toRankings) els.toRankings.href = `rankings.html?${params.toString()}`;
		if (els.toGlobe) els.toGlobe.href = `index.html?${params.toString()}`;
	}

	function populateOutcomeOptions() {
		if (!els.outcomeSelect) return;
		els.outcomeSelect.innerHTML = RESULT_MAP.map(item => (
			`<option value="${item.key}">${item.key}</option>`
		)).join('');
		els.outcomeSelect.value = state.selectedOutcomeKey;
	}

	function describeOutcome(outcomeKey, teamAName, teamBName) {
		const a = String(teamAName || 'Team A');
		const b = String(teamBName || 'Team B');
		switch (outcomeKey) {
			case '3-0': return `${a} def. ${b} 3-0`;
			case '3-1': return `${a} def. ${b} 3-1`;
			case '3-2': return `${a} def. ${b} 3-2`;
			case '2-3': return `${b} def. ${a} 3-2`;
			case '1-3': return `${b} def. ${a} 3-1`;
			case '0-3': return `${b} def. ${a} 3-0`;
			default: return 'Match result';
		}
	}

	function describeMatchByIndex(idxA, idxB, outcomeKey) {
		const a = state.rankings[idxA]?.federationName || 'Team A';
		const b = state.rankings[idxB]?.federationName || 'Team B';
		return describeOutcome(outcomeKey, a, b);
	}

	function renderExtraMatchCards(matchDetails) {
		if (!els.extraMatchCards) return;
		const details = Array.isArray(matchDetails) ? matchDetails : [];
		if (!details.length) {
			els.extraMatchCards.innerHTML = '';
			els.projectionResults?.classList.add('hidden');
			return;
		}

		const markup = details.map((detail) => {
			const displayMatchNumber = detail.order;
			const teamA = state.rankings[detail.idxA];
			const teamB = state.rankings[detail.idxB];
			if (!teamA || !teamB) return '';
			const deltaAClass = deltaClass(detail.deltaA);
			const deltaBClass = deltaClass(detail.deltaB);
			const deltaAText = `${detail.deltaA >= 0 ? '+' : ''}${detail.deltaA.toFixed(3)} pts`;
			const deltaBText = `${detail.deltaB >= 0 ? '+' : ''}${detail.deltaB.toFixed(3)} pts`;

			return `
				<section class="extra-match-block" aria-label="Match ${displayMatchNumber}">
					<div class="extra-match-head">
						<p class="extra-match-title">Match ${displayMatchNumber}</p>
					</div>
					<div class="extra-match-grid">
						<article class="team-panel">
							<div class="stage-card flag-stage">
								${flagMarkup(teamA)}
								<div>
									<div class="flag-team-name">${escapeHtml(teamA.federationName)}</div>
									<div class="flag-team-meta">Current Rank #${Number(teamA.rank)}</div>
								</div>
							</div>
							<div class="stage-card result-stage">
								<p class="result-title">Projected score change</p>
								<p class="result-value">#${Number(teamA.rank)} -> #${detail.rankA}</p>
								<p class="result-delta ${deltaAClass}">● ${deltaAText}</p>
							</div>
						</article>
						<div class="vs-column extra-vs-column">
							<div class="vs-badge">VS</div>
						</div>
						<article class="team-panel">
							<div class="stage-card flag-stage">
								${flagMarkup(teamB)}
								<div>
									<div class="flag-team-name">${escapeHtml(teamB.federationName)}</div>
									<div class="flag-team-meta">Current Rank #${Number(teamB.rank)}</div>
								</div>
							</div>
							<div class="stage-card result-stage">
								<p class="result-title">Projected score change</p>
								<p class="result-value">#${Number(teamB.rank)} -> #${detail.rankB}</p>
								<p class="result-delta ${deltaBClass}">● ${deltaBText}</p>
							</div>
						</article>
					</div>
				</section>
			`;
		}).join('');

		els.extraMatchCards.innerHTML = markup;
		els.projectionResults?.classList.remove('hidden');
	}

	function refreshOutcomeSelectLabels(teamAName, teamBName) {
		if (!els.outcomeSelect) return;
		const selectedValue = String(els.outcomeSelect.value || state.selectedOutcomeKey);
		els.outcomeSelect.innerHTML = RESULT_MAP.map(item => (
			`<option value="${item.key}">${item.key}</option>`
		)).join('');
		els.outcomeSelect.value = selectedValue;
	}

	function round2(value) {
		return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
	}

	function round3(value) {
		return Math.round((Number(value) + Number.EPSILON) * 1000) / 1000;
	}

	function erf(x) {
		const sign = x < 0 ? -1 : 1;
		const absX = Math.abs(x);
		const a1 = 0.254829592;
		const a2 = -0.284496736;
		const a3 = 1.421413741;
		const a4 = -1.453152027;
		const a5 = 1.061405429;
		const p = 0.3275911;
		const t = 1 / (1 + p * absX);
		const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
		return sign * y;
	}

	function normalCdf(z) {
		return 0.5 * (1 + erf(z / Math.sqrt(2)));
	}

	function getExpectedModel(scoreA, scoreB) {
		const delta = 8 * ((scoreA - scoreB) / 1000);
		const p1 = normalCdf(CUT_POINTS[0] + delta);
		const p2 = normalCdf(CUT_POINTS[1] + delta) - normalCdf(CUT_POINTS[0] + delta);
		const p3 = normalCdf(CUT_POINTS[2] + delta) - normalCdf(CUT_POINTS[1] + delta);
		const p4 = normalCdf(CUT_POINTS[3] + delta) - normalCdf(CUT_POINTS[2] + delta);
		const p5 = normalCdf(CUT_POINTS[4] + delta) - normalCdf(CUT_POINTS[3] + delta);
		const p6 = 1 - normalCdf(CUT_POINTS[4] + delta);
		const expected = (2 * p1) + (1.5 * p2) + (1 * p3) + (-1 * p4) + (-1.5 * p5) + (-2 * p6);

		return {
			delta,
			probabilities: [p1, p2, p3, p4, p5, p6],
			expected
		};
	}

	function getWeight() {
		if (state.tournament === 'custom') {
			const custom = Number(els.customKInput.value);
			return Number.isFinite(custom) && custom > 0 ? custom : 40;
		}
		return TOURNAMENT_WEIGHTS[state.tournament] || 40;
	}

	function byProjectedRankWithPoints(rankings, indexA, indexB, pointsA, pointsB) {
		const list = rankings.map((team, idx) => ({
			idx,
			name: team.federationName,
			points: idx === indexA ? pointsA : (idx === indexB ? pointsB : Number(team.points || 0))
		}));

		list.sort((a, b) => {
			if (b.points !== a.points) return b.points - a.points;
			return String(a.name || '').localeCompare(String(b.name || ''));
		});

		const rankMap = new Map();
		list.forEach((team, i) => rankMap.set(team.idx, i + 1));
		return rankMap;
	}

	function getProjectedStandings(rankings, indexA, indexB, pointsA, pointsB, limit = 12) {
		const list = rankings.map((team, idx) => ({
			idx,
			name: team.federationName,
			points: idx === indexA ? pointsA : (idx === indexB ? pointsB : Number(team.points || 0))
		}));

		list.sort((a, b) => {
			if (b.points !== a.points) return b.points - a.points;
			return String(a.name || '').localeCompare(String(b.name || ''));
		});

		const rankMap = new Map();
		list.forEach((team, i) => rankMap.set(team.idx, i + 1));

		return {
			rankMap,
			all: list.map((item, i) => ({
				rank: i + 1,
				name: item.name,
				points: item.points,
				idx: item.idx
			})),
			top: list.slice(0, limit).map((item, i) => ({
				rank: i + 1,
				name: item.name,
				points: item.points,
				idx: item.idx
			}))
		};
	}

	function getProjectedStandingsFromPoints(rankings, pointsByIdx, limit = 12) {
		const list = rankings.map((team, idx) => ({
			idx,
			name: team.federationName,
			points: Number(pointsByIdx[idx] ?? team.points ?? 0)
		}));

		list.sort((a, b) => {
			if (b.points !== a.points) return b.points - a.points;
			return String(a.name || '').localeCompare(String(b.name || ''));
		});

		const rankMap = new Map();
		list.forEach((team, i) => rankMap.set(team.idx, i + 1));

		return {
			rankMap,
			all: list.map((item, i) => ({
				rank: i + 1,
				name: item.name,
				points: item.points,
				idx: item.idx
			})),
			top: list.slice(0, limit).map((item, i) => ({
				rank: i + 1,
				name: item.name,
				points: item.points,
				idx: item.idx
			}))
		};
	}

	function escapeHtml(value) {
		return String(value ?? '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function flagMarkup(team) {
		const code = String(team?.federationCode || '').toLowerCase();
		const apiFlag = String(team?.flagUrl || '').trim();
		const fallback = code ? `https://flagcdn.com/w80/${code}.png` : '';
		const src = apiFlag || fallback;
		if (!src) return '<div class="flag"></div>';
		const failover = apiFlag && fallback ? ` onerror="this.onerror=null;this.src='${escapeHtml(fallback)}';"` : '';
		return `<img class="flag" src="${escapeHtml(src)}" alt="" loading="lazy"${failover}>`;
	}

	function setMetaLine(weight) {
		const labelGender = state.gender === 'women' ? 'Women' : 'Men';
		const tournamentText = els.tournament?.selectedOptions?.[0]?.textContent || 'Tournament';
		return `${labelGender} ${tournamentText} (${weight})`;
	}

	function getTournamentMethod() {
		const methods = {
			vnl: ['Volleyball Nations League', 'VNL matches use a 40-point match weight factor.', 40],
			olympics: ['Olympic Games', 'Olympic matches use the highest listed match weight factor.', 50],
			'world-championship': ['World Championship', 'World Championship matches carry a 45-point match weight factor.', 45],
			'world-cup-oqt': ['World Cup / Olympic Qualification', 'World Cup and Olympic Qualification matches use a 35-point match weight factor.', 35],
			continental: ['Continental Championship', 'Continental Championship matches use a 35-point match weight factor.', 35],
			'challenger-cup': ['Challenger Cup', 'Challenger Cup matches use a 20-point match weight factor.', 20],
			'continental-qualification': ['Continental Championship Qualification', 'Qualification matches use a 17.5-point match weight factor.', 17.5],
			'annual-continental': ['Other annual continental event', 'Other recognised annual continental events use a 10-point match weight factor.', 10],
			custom: ['Custom competition', 'Use a custom match weight factor for an exploratory projection.', getWeight()]
		};
		return methods[state.tournament] || methods.vnl;
	}

	function openMethodModal() {
		if (!els.methodModal) return;
		const [title, intro, weight] = getTournamentMethod();
		els.methodModalTitle.textContent = title;
		els.methodModalIntro.textContent = intro;
		els.methodWeight.textContent = Number(weight).toString();
		els.methodModal.classList.add('is-open');
		els.methodModal.setAttribute('aria-hidden', 'false');
		els.closeMethodBtn?.focus();
	}

	function closeMethodModal() {
		if (!els.methodModal) return;
		els.methodModal.classList.remove('is-open');
		els.methodModal.setAttribute('aria-hidden', 'true');
	}

	function closeProjectedTableModal() {
		if (!els.projectedTableModal) return;
		els.projectedTableModal.classList.remove('is-open');
		els.projectedTableModal.setAttribute('aria-hidden', 'true');
	}

	function openProjectedTableModal() {
		if (!els.projectedTableModal || !els.projectedTableContent || !state.projectedStandings) return;
		if (els.projectedTableTitle) els.projectedTableTitle.textContent = 'Full projected table';
		els.projectedTableContent.innerHTML = renderProjectedTable(state.projectedStandings.all);
		els.projectedTableModal.classList.add('is-open');
		els.projectedTableModal.setAttribute('aria-hidden', 'false');
		els.closeProjectedTableBtn?.focus();
	}

	function openProjectedTeamModal(idx) {
		const row = (state.projectedStandings?.all || []).find(item => item.idx === idx);
		const team = state.rankings[idx];
		if (!row || !team || !els.projectedTableModal || !els.projectedTableContent) return;
		const currentRank = Number(team.rank || idx + 1);
		const movement = currentRank - row.rank;
		const change = Number(row.points) - Number(team.points || 0);
		const stats = state.matchStats.get(idx) || { wins: 0, losses: 0 };
		const movementClass = movement > 0 ? 'positive' : (movement < 0 ? 'negative' : 'neutral');
		const arrow = movement > 0 ? '▲' : (movement < 0 ? '▼' : '—');
		if (els.projectedTableTitle) els.projectedTableTitle.textContent = `${row.name} projected result`;
		els.projectedTableContent.innerHTML = `
			<div class="projected-result-card">
				<div class="projected-result-team">${flagMarkup(team)}<strong>${escapeHtml(row.name)}</strong></div>
				<div class="projected-result-grid">
					<div><span>Current rank</span><strong>#${currentRank}</strong></div>
					<div><span>Projected rank</span><strong>#${row.rank}</strong></div>
					<div><span>Projected points</span><strong>${Number(row.points).toFixed(3)}</strong></div>
					<div><span>Points change</span><strong class="${movementClass}">${change >= 0 ? '+' : ''}${change.toFixed(3)}</strong></div>
					<div><span>Match record</span><strong>${stats.wins}-${stats.losses}</strong></div>
					<div><span>Movement</span><strong class="${movementClass}">${arrow} ${Math.abs(movement)}</strong></div>
				</div>
			</div>`;
		els.projectedTableModal.classList.add('is-open');
		els.projectedTableModal.setAttribute('aria-hidden', 'false');
		els.closeProjectedTableBtn?.focus();
	}

	function renderProjectedTable(rows) {
		const markup = (rows || []).map((row) => {
			const team = state.rankings[row.idx];
			const currentRank = Number(team?.rank || row.idx + 1);
			const stats = state.matchStats.get(row.idx) || { wins: 0, losses: 0 };
			const movement = currentRank - row.rank;
			const movementClass = movement > 0 ? 'positive' : (movement < 0 ? 'negative' : 'neutral');
			const arrow = movement > 0 ? '▲' : (movement < 0 ? '▼' : '—');
			const movementText = movement === 0 ? '—' : `${arrow} ${Math.abs(movement)}`;
			return `<tr>
				<td>${currentRank}</td>
				<td>${row.rank}</td>
				<td class="projected-country">${escapeHtml(row.name)}</td>
				<td>${Number(row.points).toFixed(3)}</td>
				<td>${stats.wins}-${stats.losses}</td>
				<td class="${movementClass}">${movementText}</td>
			</tr>`;
		}).join('');
		return `<div class="projected-table-wrap"><table class="ranking-table projected-table">
			<thead><tr><th>Current</th><th>Projected</th><th>Team</th><th>Points</th><th>W-L</th><th>Move</th></tr></thead>
			<tbody>${markup}</tbody>
		</table></div>`;
	}

	function setMatchVisualVisibility(visible) {
		if (els.cardsRow) els.cardsRow.classList.toggle('hidden', !visible);
		if (els.resultDisclaimer) els.resultDisclaimer.classList.toggle('hidden', !visible);
		if (els.selectedOutcomeLabel) {
			if (!visible) {
				els.selectedOutcomeLabel.textContent = '';
				els.selectedOutcomeLabel.classList.add('hidden');
			} else {
				els.selectedOutcomeLabel.classList.remove('hidden');
			}
		}
	}

	function resetCalculatedOutput() {
		state.hasCalculated = false;
		state.matchupResults = [];
		state.matchStats = new Map();
		setMatchVisualVisibility(false);
		if (els.teamAFlagStage) els.teamAFlagStage.innerHTML = '';
		if (els.teamBFlagStage) els.teamBFlagStage.innerHTML = '';
		if (els.teamAResultStage) els.teamAResultStage.innerHTML = '';
		if (els.teamBResultStage) els.teamBResultStage.innerHTML = '';
		if (els.extraMatchCards) {
			els.extraMatchCards.innerHTML = '';
			els.projectionResults?.classList.add('hidden');
		}
		if (els.cardsRow) {
			els.cardsRow.classList.remove('hidden');
		}
		renderAddedMatchups();
	}

	function renderBaselineRankingStage() {
		if (!els.rankingStage || !state.rankings.length) return;
		const projected = getProjectedStandingsFromPoints(
			state.rankings,
			state.rankings.map(team => Number(team.points || 0)),
			state.rankings.length || 200
		);
		renderRankingStage(null, null, projected, new Set());
	}

	function deltaClass(delta) {
		if (delta > 0) return 'positive';
		if (delta < 0) return 'negative';
		return 'neutral';
	}

	function renderTeamFlagStage(el, team) {
		if (!el || !team) return;
		el.innerHTML = `
			${flagMarkup(team)}
			<div>
				<div class="flag-team-name">${escapeHtml(team.federationName)}</div>
				<div class="flag-team-meta">Current Rank #${Number(team.rank)}</div>
			</div>
		`;
	}

	function renderTeamResultStage(el, team, nextRank, nextPoints, delta) {
		if (!el || !team) return;
		const arrow = nextRank < Number(team.rank) ? 'up' : (nextRank > Number(team.rank) ? 'down' : 'flat');
		const trend = arrow === 'up' ? '▲' : (arrow === 'down' ? '▼' : '●');
		el.innerHTML = `
			<p class="result-title">Result</p>
			<p class="result-value">#${Number(team.rank)} -> #${nextRank}</p>
			<p class="result-delta ${deltaClass(delta)}">${trend} ${delta >= 0 ? '+' : ''}${delta.toFixed(3)} pts</p>
		`;
	}

	function renderRankingStage(teamA, teamB, projectedStandings, focusIdxSet, outcomeStatusMap) {
		if (!els.rankingStage) return;
		state.projectedStandings = projectedStandings;
		const nowText = new Date().toLocaleString();
		const focusRows = (projectedStandings?.all || []).filter(row => focusIdxSet?.has(row.idx));
		const cards = focusRows.map(row => {
			const team = state.rankings[row.idx];
			const currentRank = Number(team?.rank || row.rank);
			const movement = currentRank - row.rank;
			const change = Number(row.points) - Number(team?.points || 0);
			const status = outcomeStatusMap?.get(row.idx) || (change > 0 ? 'positive' : (change < 0 ? 'negative' : 'neutral'));
			const arrow = movement > 0 ? '▲' : (movement < 0 ? '▼' : '—');
			const stats = state.matchStats.get(row.idx) || { wins: 0, losses: 0 };
			return `<article class="summary-card ${status}">
				${flagMarkup(team)}
				<div class="summary-card-main"><strong>${escapeHtml(row.name)}</strong><span>Current rank #${currentRank}</span></div>
				<div class="summary-card-rank"><b>#${row.rank}</b><small>Projected</small></div>
				<button class="summary-card-action" type="button" data-project-team="${row.idx}">View projected</button>
			</article>`;
		}).join('');

		els.rankingStage.innerHTML = `
			<div class="ranking-headline">
				<h4>Updated Ranking</h4>
				<p>Last update: ${escapeHtml(nowText)}</p>
			</div>
			<div class="summary-cards">${cards}</div>
			<button id="viewProjectedTableBtn" class="view-table-btn" type="button">View full projected table <i class="fa-solid fa-arrow-right" aria-hidden="true"></i></button>
		`;
		const viewButton = document.getElementById('viewProjectedTableBtn');
		if (viewButton) viewButton.addEventListener('click', openProjectedTableModal);
		els.rankingStage.querySelectorAll('[data-project-team]').forEach(button => {
			button.addEventListener('click', (event) => {
				event.stopPropagation();
				openProjectedTeamModal(Number(button.getAttribute('data-project-team')));
			});
		});
	}

	function ensureDistinctTeams() {
		if (els.teamA.value !== els.teamB.value) return;
		for (let i = 0; i < els.teamB.options.length; i += 1) {
			const val = els.teamB.options[i].value;
			if (val !== els.teamA.value) {
				els.teamB.value = val;
				break;
			}
		}
	}

	function ensureDistinctPair(selectA, selectB) {
		if (!selectA || !selectB) return;
		if (!selectA.value || !selectB.value) return;
		if (selectA.value !== selectB.value) return;
		for (let i = 0; i < selectB.options.length; i += 1) {
			const val = selectB.options[i].value;
			if (val !== selectA.value) {
				selectB.value = val;
				break;
			}
		}
	}

	function renderAddedMatchups() {
		if (!els.extraMatches) return;
		if (!state.matchups.length) {
			els.extraMatches.innerHTML = '';
			return;
		}

		els.extraMatches.innerHTML = state.matchups.map((match, index) => {
			const matchNum = index + 1;
			const teamA = state.rankings[match.idxA];
			const teamB = state.rankings[match.idxB];
			if (!teamA || !teamB) return '';

			const teamAName = teamA.federationName || 'Team A';
			const teamBName = teamB.federationName || 'Team B';

			return `
				<div class="extra-match-row" data-row-id="${escapeHtml(match.rowId)}">
					<span class="extra-match-index">Match #${matchNum}</span>
					<span class="extra-match-team">${escapeHtml(teamAName)}</span>
					<span class="extra-match-team">${escapeHtml(teamBName)}</span>
					<select class="extra-match-score-select" data-edit-match="${escapeHtml(match.rowId)}" aria-label="Score for match ${matchNum}">
						${RESULT_MAP.map(result => `<option value="${result.key}"${result.key === match.outcomeKey ? ' selected' : ''}>${result.key}</option>`).join('')}
					</select>
					<button class="extra-match-remove" type="button" aria-label="Remove matchup" data-remove-match="${escapeHtml(match.rowId)}">&times;</button>
				</div>
			`;
		}).join('');
	}

	function createExtraMatchRow() {
		const idxA = Number.parseInt(String(els.teamA?.value ?? ''), 10);
		const idxB = Number.parseInt(String(els.teamB?.value ?? ''), 10);
		const outcomeKey = String(els.outcomeSelect?.value || state.selectedOutcomeKey || '3-0');

		if (!Number.isInteger(idxA) || !Number.isInteger(idxB) || idxA === idxB) {
			if (els.selectedOutcomeLabel) {
				els.selectedOutcomeLabel.textContent = 'Select two different teams first.';
			}
			return;
		}

		state.extraMatchesCount += 1;
		state.matchups.push({
			idxA,
			idxB,
			outcomeKey,
			rowId: `match-${state.extraMatchesCount}`
		});
		renderAddedMatchups();
		calculate();
	}

	function clearExtraMatchRows() {
		state.matchups = [];
		renderAddedMatchups();
		updateCalculateVisibility();
	}

	function refreshExtraMatchRowOptions() {
		state.matchups = state.matchups.filter(match => (
			Number.isInteger(match.idxA)
			&& Number.isInteger(match.idxB)
			&& match.idxA >= 0
			&& match.idxB >= 0
			&& match.idxA < state.rankings.length
			&& match.idxB < state.rankings.length
			&& match.idxA !== match.idxB
			&& RESULT_MAP.some(result => result.key === match.outcomeKey)
		));
		renderAddedMatchups();
		updateCalculateVisibility();
	}

	function getAllMatches() {
		return state.matchups.map(match => ({
			idxA: match.idxA,
			idxB: match.idxB,
			outcomeKey: match.outcomeKey,
			isPrimary: false,
			rowId: match.rowId
		}));
	}

	function renderTeamOptions() {
		const options = state.rankings.map((team, idx) => {
			const rank = Number(team.rank) || idx + 1;
			const label = `#${rank} ${team.federationName}`;
			return `<option value="${idx}">${escapeHtml(label)}</option>`;
		}).join('');

		els.teamA.innerHTML = options;
		els.teamB.innerHTML = options;

		if (state.rankings.length > 1) {
			els.teamA.value = '0';
			els.teamB.value = '1';
		}

		refreshExtraMatchRowOptions();
	}

	function getSelectedTeams() {
		const idxA = Number(els.teamA.value);
		const idxB = Number(els.teamB.value);
		if (!Number.isInteger(idxA) || !Number.isInteger(idxB)) return null;
		if (idxA === idxB) return null;
		const teamA = state.rankings[idxA];
		const teamB = state.rankings[idxB];
		if (!teamA || !teamB) return null;
		return { teamA, teamB, idxA, idxB };
	}

	function calculate() {
		const matches = getAllMatches();
		if (!matches.length) {
			resetCalculatedOutput();
			renderBaselineRankingStage();
			if (els.selectedOutcomeLabel) {
				els.selectedOutcomeLabel.textContent = 'Add at least one matchup to calculate.';
			}
			return;
		}

		const latestMatch = matches[matches.length - 1];
		const latestTeamA = state.rankings[latestMatch.idxA];
		const latestTeamB = state.rankings[latestMatch.idxB];
		if (!latestTeamA || !latestTeamB) return;

		state.hasCalculated = true;
		setMatchVisualVisibility(true);
		refreshOutcomeSelectLabels(latestTeamA?.federationName, latestTeamB?.federationName);
		const weight = getWeight();

		setMetaLine(weight);

		const pointsByIdx = state.rankings.map(team => Number(team.points || 0));
		const matchDetails = [];
		const matchStats = new Map();
		let latestMatchProjection = null;
		let projectedStandingsForLatestMatch = null;

		for (let i = 0; i < matches.length; i += 1) {
			const match = matches[i];
			if (!Number.isInteger(match.idxA) || !Number.isInteger(match.idxB)) continue;
			if (match.idxA < 0 || match.idxB < 0 || match.idxA >= state.rankings.length || match.idxB >= state.rankings.length) continue;
			if (match.idxA === match.idxB) continue;
			const result = RESULT_MAP.find(item => item.key === match.outcomeKey);
			if (!result) continue;

			const statsA = matchStats.get(match.idxA) || { wins: 0, losses: 0 };
			const statsB = matchStats.get(match.idxB) || { wins: 0, losses: 0 };
			if (result.rA > 0) {
				statsA.wins += 1;
				statsB.losses += 1;
			} else {
				statsA.losses += 1;
				statsB.wins += 1;
			}
			matchStats.set(match.idxA, statsA);
			matchStats.set(match.idxB, statsB);

			const teamAName = state.rankings[match.idxA]?.federationName || 'Team A';
			const teamBName = state.rankings[match.idxB]?.federationName || 'Team B';
			const resultLabel = describeOutcome(match.outcomeKey, teamAName, teamBName);

			// Cumulative calculation: each new match starts from updated points.
			const currentA = Number(pointsByIdx[match.idxA] || 0);
			const currentB = Number(pointsByIdx[match.idxB] || 0);
			const model = getExpectedModel(currentA, currentB);
			// FIVB scales the difference between the actual and expected
			// set-score values by the competition factor and 8.
			const rawDeltaA = (weight * (result.rA - model.expected)) / 8;
			const deltaA = round3(rawDeltaA);
			const deltaB = round3(-deltaA);
			const projectedPointsA = round3(currentA + deltaA);
			const projectedPointsB = round3(currentB + deltaB);

			pointsByIdx[match.idxA] = projectedPointsA;
			pointsByIdx[match.idxB] = projectedPointsB;

			const projectedSnapshot = getProjectedStandingsFromPoints(
				state.rankings,
				pointsByIdx,
				state.rankings.length || 200
			);
			const projectedRankMap = projectedSnapshot.rankMap;
			projectedStandingsForLatestMatch = projectedSnapshot;

			latestMatchProjection = {
				idxA: match.idxA,
				idxB: match.idxB,
				outcomeKey: match.outcomeKey,
				displayLabel: resultLabel,
				rankA: projectedRankMap.get(match.idxA),
				rankB: projectedRankMap.get(match.idxB),
				pointsA: projectedPointsA,
				pointsB: projectedPointsB,
				deltaA,
				deltaB,
				expected: model.expected,
				ssv: result.rA,
				ssvB: result.rB,
				weight
			};

			matchDetails.push({
				order: i + 1,
				rowId: match.rowId,
				idxA: match.idxA,
				idxB: match.idxB,
				teamA: teamAName,
				teamB: teamBName,
				result: resultLabel,
				rankA: projectedRankMap.get(match.idxA),
				rankB: projectedRankMap.get(match.idxB),
				pointsA: projectedPointsA,
				pointsB: projectedPointsB,
				deltaA,
				deltaB,
				expectedA: model.expected,
				expectedB: -model.expected,
				ssvA: result.rA,
				ssvB: result.rB
			});
		}

		if (!latestMatchProjection) return;

		const selectedOutcome = {
			key: latestMatchProjection.outcomeKey,
			displayLabel: latestMatchProjection.displayLabel,
			rankA: latestMatchProjection.rankA,
			rankB: latestMatchProjection.rankB,
			pointsA: latestMatchProjection.pointsA,
			pointsB: latestMatchProjection.pointsB,
			deltaA: latestMatchProjection.deltaA,
			deltaB: latestMatchProjection.deltaB,
			primaryDeltaA: latestMatchProjection.deltaA,
			primaryDeltaB: latestMatchProjection.deltaB,
			projectedStandings: projectedStandingsForLatestMatch
		};

		state.teamAName = latestTeamA.federationName;
		state.teamBName = latestTeamB.federationName;

		// Hide the old main cards area - use unified extraMatches template for all
		if (els.cardsRow) {
			els.cardsRow.classList.add('hidden');
		}
		if (els.selectedOutcomeLabel) {
			els.selectedOutcomeLabel.textContent = selectedOutcome.displayLabel;
		}
		state.matchupResults = matchDetails;
		state.matchStats = matchStats;
		renderExtraMatchCards(matchDetails);
		renderAddedMatchups();
		const focusIdxSet = new Set();
		const outcomeStatusMap = new Map();
		matches.forEach(match => {
			const matchResult = RESULT_MAP.find(item => item.key === match.outcomeKey);
			if (!matchResult) return;
			focusIdxSet.add(match.idxA);
			focusIdxSet.add(match.idxB);
			outcomeStatusMap.set(match.idxA, matchResult.rA > 0 ? 'positive' : 'negative');
			outcomeStatusMap.set(match.idxB, matchResult.rB > 0 ? 'positive' : 'negative');
		});
		renderRankingStage(latestTeamA, latestTeamB, selectedOutcome.projectedStandings, focusIdxSet, outcomeStatusMap);
	}

	async function loadRankings() {
		try {
			state.rankings = await RankingFetcher.fetchCurrentRankings(state.gender);
			state.matchups = [];
			state.matchStats = new Map();
			state.extraMatchesCount = 0;
			renderAddedMatchups();
			updateCalculateVisibility();
			renderTeamOptions();
			setMetaLine(getWeight());
			if (!state.hasCalculated) {
				setMatchVisualVisibility(false);
				renderBaselineRankingStage();
			} else {
				calculate();
			}
		} catch (error) {
			if (els.selectedOutcomeLabel) {
				els.selectedOutcomeLabel.textContent = `Failed to load rankings: ${escapeHtml(error?.message || 'unknown error')}`;
			}
		}
	}

	function syncFromControls() {
		state.gender = els.gender.value === 'men' ? 'men' : 'women';
		state.tournament = els.tournament.value;
		const custom = state.tournament === 'custom';
		els.customKWrap.classList.toggle('hidden', !custom);
		updateContextLinks();
	}

	function setupEvents() {
		if (els.methodInfoBtn) els.methodInfoBtn.addEventListener('click', openMethodModal);
		if (els.closeMethodBtn) els.closeMethodBtn.addEventListener('click', closeMethodModal);
		if (els.methodModal) {
			els.methodModal.addEventListener('click', (event) => {
				if (event.target.closest('[data-close-method]')) closeMethodModal();
			});
		}
		document.addEventListener('keydown', (event) => {
			if (event.key === 'Escape') {
				closeMethodModal();
				closeProjectedTableModal();
			}
		});

		els.gender.addEventListener('change', async () => {
			syncFromControls();
			state.hasCalculated = false;
			await loadRankings();
		});

		els.tournament.addEventListener('change', () => {
			syncFromControls();
			if (state.hasCalculated) {
				calculate();
			} else {
				setMetaLine(getWeight());
				renderBaselineRankingStage();
			}
		});

		els.customKInput.addEventListener('input', () => {
			if (state.tournament !== 'custom') return;
			if (state.hasCalculated) {
				calculate();
			} else {
				setMetaLine(getWeight());
				renderBaselineRankingStage();
			}
		});

		if (els.outcomeSelect) {
			els.outcomeSelect.addEventListener('change', () => {
				state.selectedOutcomeKey = String(els.outcomeSelect.value || '3-0');
				if (state.hasCalculated) calculate();
			});
		}

		els.teamA.addEventListener('change', () => {
			if (state.hasCalculated) calculate();
		});
		els.teamB.addEventListener('change', () => {
			if (state.hasCalculated) calculate();
		});
		els.calculateBtn.addEventListener('click', calculate);

		if (els.addMatchBtn) {
			els.addMatchBtn.addEventListener('click', () => {
				createExtraMatchRow();
				calculate();
			});
		}

		if (els.extraMatches) {
			els.extraMatches.addEventListener('change', (event) => {
				const select = event.target.closest('[data-edit-match]');
				if (!select) return;
				const rowId = String(select.getAttribute('data-edit-match') || '');
				const match = state.matchups.find(item => item.rowId === rowId);
				if (!match) return;
				match.outcomeKey = String(select.value);
				calculate();
			});
			els.extraMatches.addEventListener('click', (event) => {
				const button = event.target.closest('[data-remove-match]');
				if (!button) return;
				const rowId = String(button.getAttribute('data-remove-match') || '');
				if (!rowId) return;
				state.matchups = state.matchups.filter(match => match.rowId !== rowId);
				renderAddedMatchups();
				updateCalculateVisibility();
				if (state.matchups.length) {
					calculate();
				} else {
					resetCalculatedOutput();
					renderBaselineRankingStage();
				}
			});
		}

		if (els.extraMatchCards) {
			els.extraMatchCards.addEventListener('click', (event) => {
				const button = event.target.closest('[data-clear-extra-row]');
				if (!button) return;
				const rowId = String(button.getAttribute('data-clear-extra-row') || '');
				if (!rowId || !els.extraMatches) return;
				const row = els.extraMatches.querySelector(`.extra-match-row[data-row-id="${rowId}"]`);
				if (!row) return;
				row.remove();
				calculate();
			});
		}

		window.addEventListener('pageshow', (event) => {
			if (!event.persisted) return;
			resetCalculatedOutput();
			renderBaselineRankingStage();
		});

		if (els.howHelpBtn && els.howHelp) {
			els.howHelpBtn.addEventListener('click', (event) => {
				event.stopPropagation();
				els.howHelp.classList.toggle('open');
				const pop = document.getElementById('howHelpPopover');
				if (pop) {
					pop.setAttribute('aria-hidden', els.howHelp.classList.contains('open') ? 'false' : 'true');
				}
			});

			document.addEventListener('click', (event) => {
				if (!els.howHelp.contains(event.target)) {
					els.howHelp.classList.remove('open');
					const pop = document.getElementById('howHelpPopover');
					if (pop) pop.setAttribute('aria-hidden', 'true');
				}
			});
		}

		setupTutorial();

	}

	const tutorialSteps = [
		{
			target: '.controls-card',
			title: 'Set the competition',
			text: 'Choose the gender and competition. These settings determine the ranking data and match weight.'
		},
		{
			target: '.scenario-grid',
			title: 'Choose the match',
			text: 'Select two countries, choose a set score, then press Add match to save the scenario.'
		},
		{
			target: '#rankingStage',
			title: 'Review updated rankings',
			text: 'The ranking bars show each selected country’s current rank and projected rank. Open a row to see its result.'
		},
		{
			target: '#howHelpBtn',
			title: 'Need an explanation?',
			text: 'Use this help button anytime to review how the projection and point movement work.'
		}
	];

	function setTutorialComplete() {
		try {
			window.localStorage.setItem('fivb-calculator-tutorial-complete', 'true');
		} catch (error) {
			// Tutorial completion is optional; the walkthrough can still close.
		}
	}

	function closeTutorial() {
		if (!els.calculatorTutorial) return;
		document.querySelectorAll('.tutorial-target').forEach(element => element.classList.remove('tutorial-target'));
		els.calculatorTutorial.classList.remove('is-open');
		els.calculatorTutorial.setAttribute('aria-hidden', 'true');
		setTutorialComplete();
	}

	function renderTutorialStep(index) {
		const step = tutorialSteps[index];
		if (!step || !els.calculatorTutorial) return;
		document.querySelectorAll('.tutorial-target').forEach(element => element.classList.remove('tutorial-target'));
		const target = document.querySelector(step.target);
		if (target) {
			target.classList.add('tutorial-target');
			target.scrollIntoView({ behavior: 'smooth', block: 'center' });
		}
		els.tutorialStep.textContent = `Step ${index + 1} of ${tutorialSteps.length}`;
		els.tutorialTitle.textContent = step.title;
		els.tutorialText.textContent = step.text;
		els.tutorialBack.disabled = index === 0;
		els.tutorialNext.textContent = index === tutorialSteps.length - 1 ? 'Finish' : 'Next';
		els.calculatorTutorial.dataset.step = String(index);
	}

	function setupTutorial() {
		if (!els.calculatorTutorial) return;
		let completed = false;
		try {
			completed = window.localStorage.getItem('fivb-calculator-tutorial-complete') === 'true';
		} catch (error) {
			completed = false;
		}
		if (completed) return;

		let currentStep = 0;
		renderTutorialStep(currentStep);
		els.calculatorTutorial.classList.add('is-open');
		els.calculatorTutorial.setAttribute('aria-hidden', 'false');
		els.tutorialNext.addEventListener('click', () => {
			if (currentStep >= tutorialSteps.length - 1) {
				closeTutorial();
				return;
			}
			currentStep += 1;
			renderTutorialStep(currentStep);
		});
		els.tutorialBack.addEventListener('click', () => {
			if (currentStep === 0) return;
			currentStep -= 1;
			renderTutorialStep(currentStep);
		});
		els.tutorialSkip.addEventListener('click', closeTutorial);
	}

	async function init() {
		parseParams();
		populateOutcomeOptions();
		updateCalculateVisibility();
		resetCalculatedOutput();
		els.gender.value = state.gender;
		els.tournament.value = state.tournament;
		if (els.outcomeSelect) {
			els.outcomeSelect.value = state.selectedOutcomeKey;
		}
		syncFromControls();
		setupEvents();
		await loadRankings();
	}

	void init();
})();
