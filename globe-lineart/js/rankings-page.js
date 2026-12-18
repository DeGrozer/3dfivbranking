(function() {
	const titleEl = document.getElementById('pageTitle');
	const womenTab = document.getElementById('womenTab');
	const menTab = document.getElementById('menTab');
	const searchEl = document.getElementById('rankSearch');
	const listEl = document.getElementById('rankingsBody');
	const asOfEl = document.getElementById('asOfDate');
	const calculatorLinkEl = document.getElementById('calculatorLink');
	const kpiCardsEl = document.getElementById('kpiCards');
	const historyCache = new Map();

	let currentGender = 'women';
	let currentTournament = '';
	let currentRankings = [];
	let openTeamCode = '';
	let historyRequestId = 0;
	let currentTimeframe = 'all';

	function cloneTemplate(id) {
		const template = document.getElementById(id);
		if (!template?.content?.firstElementChild) {
			throw new Error(`Missing rankings template: ${id}`);
		}
		return template.content.firstElementChild.cloneNode(true);
	}

	function escapeHtml(value) {
		return String(value ?? '')
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;')
			.replace(/'/g, '&#39;');
	}

	function formatDate(value, options = {}) {
		const date = value ? new Date(value) : null;
		if (!date || Number.isNaN(date.getTime())) return 'Date unavailable';
		return date.toLocaleDateString('en-US', options);
	}

	function formatPoints(value) {
		const points = Number(value);
		return Number.isFinite(points) ? points.toFixed(2) : '—';
	}

	function formatSigned(value) {
		const amount = Number(value);
		if (!Number.isFinite(amount)) return '—';
		return `${amount > 0 ? '+' : ''}${amount.toFixed(2)}`;
	}

	function teamCode(team) {
		return String(team.teamCode3 || '').toUpperCase();
	}

	function updateAsOfDate() {
		const date = RankingFetcher.getRankingDate(currentGender);
		asOfEl.textContent = date
			? `Official ranking date: ${formatDate(date, { year: 'numeric', month: 'long', day: 'numeric' })}`
			: 'Official ranking date unavailable';
	}

	function renderHeader() {
		const isWomen = currentGender === 'women';
		titleEl.textContent = currentTournament === 'vnl'
			? `${isWomen ? "Women's" : "Men's"} VNL Teams`
			: `${isWomen ? "Women's" : "Men's"} National Team Rankings`;
		womenTab.setAttribute('aria-selected', String(isWomen));
		menTab.setAttribute('aria-selected', String(!isWomen));
		updateCalculatorLink();
	}

	function updateCalculatorLink() {
		const params = new URLSearchParams({ gender: currentGender });
		if (currentTournament) params.set('tournament', currentTournament);
		calculatorLinkEl.href = `calculator.html?${params.toString()}`;
	}

	async function getTournamentFilterSet() {
		if (currentTournament !== 'vnl') return null;
		try {
			const snapshot = await RankingFetcher.getVnlSeasonSnapshot(currentGender, { year: new Date().getFullYear() });
			const teams = Array.isArray(snapshot?.teams) ? snapshot.teams : [];
			return teams.length
				? new Set(teams.map(team => String(team.federationName || '').toLowerCase().trim()))
				: null;
		} catch (error) {
			console.warn('Failed to load VNL filter snapshot:', error);
			return null;
		}
	}

	function filterByTimeframe(series, range = currentTimeframe) {
		if (!Array.isArray(series) || range === 'all') return Array.isArray(series) ? series : [];
		const years = Number(range);
		if (!Number.isFinite(years)) return series;
		const cutoff = new Date();
		cutoff.setFullYear(cutoff.getFullYear() - years);
		return series.filter(item => {
			const date = new Date(item.date);
			return !Number.isNaN(date.getTime()) && date >= cutoff;
		});
	}

	function renderKpiCards(rankings) {
		const cards = [];
		if (rankings.length) {
			const top = rankings.find(team => Number(team.rank) === 1) || rankings[0];
			cards.push({
				key: 'top',
				label: 'Top Ranked',
				value: `${top.teamName} #${top.rank}`,
				note: `${formatPoints(top.wrs)} points`,
				primary: true
			});

			const climber = rankings.filter(team => Number(team.rankChange) > 0)
				.sort((a, b) => b.rankChange - a.rankChange)[0];
			cards.push({
				key: 'climber',
				label: 'Biggest Climber',
				value: climber ? `${climber.teamName} +${climber.rankChange}` : 'No movement',
				note: climber ? `Moved from #${climber.previousRank} to #${climber.rank}` : 'No upward changes this update',
				state: climber ? 'delta-positive' : ''
			});

			const records = rankings.map(team => {
				const history = Array.isArray(team.rankHistory) ? team.rankHistory : [];
				const latestDate = history[history.length - 1]?.date;
				const previousRanks = history.filter(point => point.date !== latestDate)
					.map(point => Number(point.rank))
					.filter(Number.isFinite);
				const previousBest = previousRanks.length ? Math.min(...previousRanks) : null;
				return previousBest !== null && Number(team.rank) < previousBest
					? { ...team, previousBest }
					: null;
			}).filter(Boolean).sort((a, b) => a.rank - b.rank);
			const hasComparableHistory = rankings.some(team => Array.isArray(team.rankHistory) && team.rankHistory.length > 1);
			const historyStart = rankings
				.map(team => team.rankHistory?.[0]?.date)
				.filter(Boolean)
				.sort()[0];
			const record = records[0];
			cards.push({
				key: 'highest',
				label: 'New Highest Rank',
				value: record ? `${record.teamName} #${record.rank}` : (hasComparableHistory ? 'No new record' : 'Tracking starts now'),
				note: record
					? `New tracked best; previous high #${record.previousBest}`
					: (hasComparableHistory
						? 'No team beat its saved best this update'
						: `Rank records need two snapshots${historyStart ? `; tracking began ${formatDate(historyStart, { year: 'numeric', month: 'short' })}` : ''}`),
				state: record ? 'delta-positive' : ''
			});

			const drop = rankings.filter(team => Number(team.rankChange) < 0)
				.sort((a, b) => a.rankChange - b.rankChange)[0];
			cards.push({
				key: 'drop',
				label: 'Biggest Drop',
				value: drop ? `${drop.teamName} ${drop.rankChange}` : 'No drops',
				note: drop ? `Moved from #${drop.previousRank} to #${drop.rank}` : 'No downward changes this update',
				state: drop ? 'delta-negative' : ''
			});

			const pointLoss = rankings.filter(team => Number(team.pointChange) < 0)
				.sort((a, b) => a.pointChange - b.pointChange)[0];
			cards.push({
				key: 'lost',
				label: 'Most Points Lost',
				value: pointLoss ? `${pointLoss.teamName} ${formatSigned(pointLoss.pointChange)}` : 'No losses',
				note: pointLoss ? 'Largest points decrease this update' : 'No negative points changes this update',
				state: pointLoss ? 'delta-negative' : ''
			});
		}

		kpiCardsEl.replaceChildren();
		cards.forEach(card => {
			const element = cloneTemplate('kpiCardTemplate');
			element.classList.toggle('summary-card-primary', !!card.primary);
			element.querySelector('.summary-label').textContent = card.label;
			const value = element.querySelector('.summary-value');
			value.textContent = card.value;
			if (card.state) value.classList.add(card.state);
			element.querySelector('.summary-note').textContent = card.note;
			kpiCardsEl.append(element);
		});
	}

	function renderRankMovement(team, element) {
		const movement = Number(team.rankChange);
		element.className = 'movement';
		if (!Number.isFinite(movement)) {
			element.textContent = '—';
			element.setAttribute('aria-label', 'Rank movement unavailable');
		} else if (movement > 0) {
			element.classList.add('movement-up');
			element.textContent = `↑ ${movement}`;
			element.setAttribute('aria-label', `Up ${movement} places`);
		} else if (movement < 0) {
			element.classList.add('movement-down');
			element.textContent = `↓ ${Math.abs(movement)}`;
			element.setAttribute('aria-label', `Down ${Math.abs(movement)} places`);
		} else {
			element.classList.add('movement-flat');
			element.textContent = '—';
			element.setAttribute('aria-label', 'No rank change');
		}
	}

	function renderCountry(team, row) {
		const flagWrap = row.querySelector('.flag-wrap');
		if (team.flagUrl) {
			const flag = document.createElement('img');
			flag.className = 'country-flag';
			flag.src = team.flagUrl;
			flag.alt = '';
			flag.loading = 'lazy';
			flag.decoding = 'async';
			flagWrap.append(flag);
		} else {
			const fallback = document.createElement('span');
			fallback.className = 'flag-fallback';
			fallback.textContent = team.teamCode3 || '—';
			flagWrap.append(fallback);
		}
		row.querySelector('.country-name').textContent = team.teamName;
		row.querySelector('.country-code').textContent = team.teamCode3 || '—';
	}

	function renderRankingRow(team) {
		const row = cloneTemplate('rankingRowTemplate');
		const code = teamCode(team);
		const panelId = `details-${code || 'country'}`;
		row.querySelector('.rank-value').textContent = `#${team.rank}`;
		renderRankMovement(team, row.querySelector('.movement'));
		renderCountry(team, row);

		row.querySelector('.points-value').textContent = formatPoints(team.wrs);
		const pointsChange = row.querySelector('.points-change');
		if (Number.isFinite(Number(team.pointChange))) {
			pointsChange.textContent = `${formatSigned(team.pointChange)} pts`;
			if (team.pointChange > 0) pointsChange.classList.add('delta-positive');
			if (team.pointChange < 0) pointsChange.classList.add('delta-negative');
		} else {
			pointsChange.textContent = 'Change unavailable';
		}

		const moreButton = row.querySelector('.more-toggle');
		const expanded = openTeamCode === code;
		moreButton.setAttribute('aria-expanded', String(expanded));
		moreButton.setAttribute('aria-controls', panelId);
		moreButton.querySelector('.sr-only').textContent = expanded ? `Hide ${team.teamName} details` : `Show ${team.teamName} details`;
		moreButton.addEventListener('click', () => {
			openTeamCode = expanded ? '' : code;
			currentTimeframe = 'all';
			historyRequestId++;
			renderRows();
		});
		return row;
	}

	function renderFixtureCard(match) {
		const card = cloneTemplate('fixtureCardTemplate');
		const result = card.querySelector('.fixture-result');
		const won = match.result === 'W';
		result.textContent = won ? 'WIN' : (match.result === 'L' ? 'LOSS' : 'RESULT');
		if (match.result === 'W') result.classList.add('result-win');
		if (match.result === 'L') result.classList.add('result-loss');

		const date = card.querySelector('.fixture-date');
		const parsedDate = new Date(match.date);
		if (!Number.isNaN(parsedDate.getTime())) {
			date.dateTime = parsedDate.toISOString();
			date.textContent = formatDate(parsedDate, { year: 'numeric', month: 'short', day: 'numeric' });
		} else {
			date.textContent = 'Date unavailable';
		}

		card.querySelector('.fixture-opponent').textContent = `vs ${match.opponent || 'Unknown opponent'}`;
		card.querySelector('.fixture-score').textContent = match.score || 'Score unavailable';
		card.querySelector('.fixture-event').textContent = match.event || 'Competition unavailable';
		const points = card.querySelector('.fixture-points');
		points.textContent = `${formatSigned(match.increment)} pts`;
		if (match.increment > 0) points.classList.add('delta-positive');
		if (match.increment < 0) points.classList.add('delta-negative');
		return card;
	}

	function createSvgElement(name, attributes = {}) {
		const element = document.createElementNS('http://www.w3.org/2000/svg', name);
		Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
		return element;
	}

	function renderHistoryChart(container, series, options = {}) {
		container.replaceChildren();
		const filtered = filterByTimeframe(series, options.range || currentTimeframe)
			.filter(point => Number.isFinite(Number(point.value)))
			.sort((a, b) => new Date(a.date) - new Date(b.date));
		if (!filtered.length) {
			const empty = document.createElement('p');
			empty.className = 'chart-empty';
			empty.textContent = options.emptyText || 'No history is available for this timeframe.';
			container.append(empty);
			return;
		}

		const samples = filtered.length > 100
			? Array.from({ length: 100 }, (_, index) => filtered[Math.round(index * (filtered.length - 1) / 99)])
			: filtered;
		const width = 720;
		const height = 172;
		const pad = { top: 14, right: 12, bottom: 23, left: 12 };
		const plotWidth = width - pad.left - pad.right;
		const plotHeight = height - pad.top - pad.bottom;
		const values = samples.map(point => Number(point.value));
		let minimum = Math.min(...values);
		let maximum = Math.max(...values);
		if (minimum === maximum) {
			minimum -= 1;
			maximum += 1;
		}
		const coordinates = samples.map((point, index) => {
			const ratio = (Number(point.value) - minimum) / (maximum - minimum);
			return {
				x: samples.length === 1 ? width / 2 : pad.left + index / (samples.length - 1) * plotWidth,
				y: options.invert
					? pad.top + ratio * plotHeight
					: pad.top + (1 - ratio) * plotHeight,
				point
			};
		});

		const wrapper = document.createElement('div');
		wrapper.className = 'history-chart-wrap';
		const svg = createSvgElement('svg', {
			class: 'history-chart',
			viewBox: `0 0 ${width} ${height}`,
			role: 'img',
			'aria-label': options.label || 'Volleyball ranking history'
		});
		if (coordinates.length > 1) {
			const line = createSvgElement('polyline', {
				class: 'chart-line',
				points: coordinates.map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
			});
			svg.append(line);
		}

		const tooltip = document.createElement('div');
		tooltip.className = 'chart-tooltip';
		tooltip.hidden = true;
		coordinates.forEach(({ x, y, point }, index) => {
			const valueLabel = options.invert ? `Rank #${point.value}` : `${formatPoints(point.value)} points`;
			const tooltipText = `${formatDate(point.date, { year: 'numeric', month: 'short', day: 'numeric' })} · ${valueLabel}`;
			const node = createSvgElement('circle', {
				class: 'chart-node',
				cx: x.toFixed(1),
				cy: y.toFixed(1),
				r: 4,
				tabindex: 0,
				role: 'button',
				'aria-label': tooltipText,
				'data-point-index': index
			});
			const title = createSvgElement('title');
			title.textContent = tooltipText;
			node.append(title);
			const showTooltip = () => {
				tooltip.textContent = tooltipText;
				tooltip.hidden = false;
				tooltip.style.left = `${Math.max(0, x / width * wrapper.clientWidth)}px`;
				tooltip.style.top = `${Math.max(0, y / height * wrapper.clientHeight - 28)}px`;
			};
			node.addEventListener('pointerenter', showTooltip);
			node.addEventListener('focus', showTooltip);
			node.addEventListener('click', showTooltip);
			node.addEventListener('pointerleave', () => { tooltip.hidden = true; });
			node.addEventListener('blur', () => { tooltip.hidden = true; });
			svg.append(node);
		});

		const firstLabel = createSvgElement('text', { class: 'chart-axis-label', x: pad.left, y: height - 4 });
		firstLabel.textContent = formatDate(samples[0].date, { year: 'numeric', month: 'short' });
		const lastLabel = createSvgElement('text', {
			class: 'chart-axis-label',
			x: width - pad.right,
			y: height - 4,
			'text-anchor': 'end'
		});
		lastLabel.textContent = formatDate(samples[samples.length - 1].date, { year: 'numeric', month: 'short' });
		svg.append(firstLabel, lastLabel);
		wrapper.append(svg, tooltip);
		container.append(wrapper);

		if (filtered.length === 1) {
			const note = document.createElement('p');
			note.className = 'history-tracking-note';
			note.textContent = 'One saved point so far; more history appears as rankings update.';
			container.append(note);
		}
	}

	function renderExpandedRow(team) {
		const row = cloneTemplate('expandedRowTemplate');
		const panel = row.querySelector('.expanded-panel');
		const code = teamCode(team);
		row.querySelector('.expanded-country-title').textContent = `${team.teamName} — recent results and history`;
		row.querySelector('.expanded-state').textContent = 'Loading team history...';
		row.querySelector('.history-range-label').textContent = 'Showing all available history';
		row.querySelector('.fixture-list').innerHTML = '<div class="fixture-empty">Loading fixtures...</div>';
		row.querySelector('.rank-chart').innerHTML = '<p class="chart-empty">Loading rank history...</p>';
		row.querySelector('.points-chart').innerHTML = '<p class="chart-empty">Loading point history...</p>';
		row.querySelector('.history-tracking-note').textContent = '';
		row.querySelectorAll('.timeframe-filters button').forEach(button => {
			const active = button.dataset.range === currentTimeframe;
			button.setAttribute('aria-pressed', String(active));
			button.addEventListener('click', () => {
				currentTimeframe = button.dataset.range;
				row.querySelectorAll('.timeframe-filters button').forEach(filter => {
					filter.setAttribute('aria-pressed', String(filter === button));
				});
				row.querySelector('.history-range-label').textContent = currentTimeframe === 'all'
					? 'Showing all available history'
					: `Showing the last ${currentTimeframe} year${currentTimeframe === '1' ? '' : 's'}`;
				const history = historyCache.get(`${currentGender}:${code}`);
				if (history) renderHistoryCharts(row, team, history);
			});
		});
		panel.id = `details-${code || 'country'}`;
		panel.dataset.teamCode = code;
		return row;
	}

	function normalizeMatch(match) {
		const isHome = !!match.isHomeTeamActive;
		const scoreParts = String(match.result || '').split('-').map(value => Number(value.trim()));
		const score = scoreParts.length === 2
			? `${isHome ? scoreParts[0] : scoreParts[1]}-${isHome ? scoreParts[1] : scoreParts[0]}`
			: '';
		return {
			date: match.localDate,
			opponent: isHome ? match.awayTeam : match.homeTeam,
			score,
			event: match.eventName || '',
			result: typeof match.isWin === 'boolean' ? (match.isWin ? 'W' : 'L') : '',
			increment: Number(match.increment) || 0,
			points: Number(isHome ? match.homeWRS : match.awayWRS)
		};
	}

	function renderHistoryCharts(row, team, history) {
		const rankSeries = Array.isArray(team.rankHistory)
			? team.rankHistory.map(point => ({ date: point.date, value: Number(point.rank) }))
			: [];
		const pointSeries = history.matches
			.map(match => ({ date: match.date, value: match.points }))
			.filter(point => Number.isFinite(point.value));

		renderHistoryChart(row.querySelector('.rank-chart'), rankSeries, {
			invert: true,
			label: `${team.teamName} historical rank`,
			emptyText: 'No saved rank snapshots yet.'
		});
		renderHistoryChart(row.querySelector('.points-chart'), pointSeries, {
			label: `${team.teamName} historical ranking points`,
			emptyText: 'No match point history available.'
		});

		const note = row.querySelector('.history-tracking-note');
		const startDate = team.rankHistory?.[0]?.date;
		note.textContent = rankSeries.length > 1
			? `Rank snapshots tracked since ${formatDate(startDate, { year: 'numeric', month: 'short', day: 'numeric' })}.`
			: `Historical rank data starts with saved snapshots${startDate ? ` from ${formatDate(startDate, { year: 'numeric', month: 'short', day: 'numeric' })}` : ''}; it is not supplied as a full archive by Volleyball World.`;
	}

	function renderFixtures(row, matches) {
		const fixtureList = row.querySelector('.fixture-list');
		fixtureList.replaceChildren();
		const latestFive = [...matches].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
		if (!latestFive.length) {
			const empty = document.createElement('div');
			empty.className = 'fixture-empty';
			empty.textContent = 'No match fixtures are available for this team.';
			fixtureList.append(empty);
			return;
		}
		latestFive.forEach(match => fixtureList.append(renderFixtureCard(match)));
	}

	function renderExpandedPanel(row, team, history) {
		renderFixtures(row, history.matches);
		row.querySelector('.expanded-state').textContent = `${history.matches.length} match records`;
		renderHistoryCharts(row, team, history);
	}

	async function loadExpandedData(team, row) {
		const requestId = ++historyRequestId;
		const cacheKey = `${currentGender}:${teamCode(team)}`;
		try {
			let history = historyCache.get(cacheKey);
			if (!history) {
				const ranking = await RankingFetcher.getCountryRanking(team.teamName, currentGender);
				if (!ranking || !Array.isArray(ranking.teamMatches)) {
					throw new Error(`No match history returned for ${team.teamName}`);
				}
				history = { matches: ranking.teamMatches.map(normalizeMatch) };
				historyCache.set(cacheKey, history);
			}
			if (requestId !== historyRequestId || !row.isConnected) return;
			renderExpandedPanel(row, team, history);
		} catch (error) {
			console.error(`Failed to load history for ${team.teamName}:`, error);
			if (requestId !== historyRequestId || !row.isConnected) return;
			const status = row.querySelector('.expanded-state');
			status.textContent = 'History could not be loaded.';
			const retry = document.createElement('button');
			retry.className = 'retry-history';
			retry.type = 'button';
			retry.textContent = 'Retry';
			retry.addEventListener('click', () => void loadExpandedData(team, row));
			status.append(' ', retry);
		}
	}

	function renderRows() {
		if (!currentRankings.length) {
			listEl.innerHTML = '<tr class="empty-row"><td colspan="4">No rankings are available for this category.</td></tr>';
			return;
		}
		const term = searchEl.value.toLowerCase().trim();
		const visibleRankings = currentRankings.filter(team => {
			if (!term) return true;
			return [team.teamName, team.teamCode, team.teamCode3]
				.some(value => String(value || '').toLowerCase().includes(term));
		});
		if (!visibleRankings.length) {
			listEl.innerHTML = '<tr class="empty-row"><td colspan="4">No countries match your search.</td></tr>';
			return;
		}

		listEl.replaceChildren();
		visibleRankings.forEach(team => {
			const row = renderRankingRow(team);
			listEl.append(row);
			if (teamCode(team) === openTeamCode) {
				const expandedRow = renderExpandedRow(team);
				listEl.append(expandedRow);
				void loadExpandedData(team, expandedRow);
			}
		});
	}

	async function loadRankings() {
		listEl.innerHTML = '<tr class="loading-row"><td colspan="4">Loading rankings...</td></tr>';
		openTeamCode = '';
		historyRequestId++;
		try {
			const [rankings, tournamentFilter] = await Promise.all([
				RankingFetcher.getAllRankings(currentGender),
				getTournamentFilterSet()
			]);
			updateAsOfDate();
			currentRankings = tournamentFilter
				? rankings.filter(team => tournamentFilter.has(String(team.teamName || '').toLowerCase().trim()))
				: rankings;
			renderHeader();
			renderKpiCards(currentRankings);
			renderRows();
		} catch (error) {
			console.error('Failed to load rankings:', error);
			updateAsOfDate();
			currentRankings = [];
			renderKpiCards([]);
			listEl.innerHTML = '<tr class="empty-row"><td colspan="4">Rankings could not be loaded. Please try again later.</td></tr>';
		}
	}

	async function switchGender(gender) {
		if (currentGender === gender) return;
		currentGender = gender;
		renderHeader();
		await loadRankings();
		const params = new URLSearchParams(window.location.search);
		params.set('gender', currentGender);
		if (currentTournament) params.set('tournament', currentTournament);
		else params.delete('tournament');
		history.replaceState({}, '', `rankings.html?${params.toString()}`);
	}

	function init() {
		const params = new URLSearchParams(window.location.search);
		currentGender = params.get('gender') === 'men' ? 'men' : 'women';
		currentTournament = params.get('tournament') === 'vnl' ? 'vnl' : '';
		renderHeader();
		womenTab.addEventListener('click', () => void switchGender('women'));
		menTab.addEventListener('click', () => void switchGender('men'));
		searchEl.addEventListener('input', renderRows);
		void loadRankings();
	}

	init();
})();
