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
	const historyRangeCache = new Map();

	let currentGender = 'women';
	let currentTournament = '';
	let currentRankings = [];
	let openTeamCode = '';
	let historyRequestId = 0;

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
		return Number.isFinite(points) ? points.toFixed(1) : '—';
	}

	function formatSigned(value) {
		const amount = Number(value);
		if (!Number.isFinite(amount)) return '—';
		return `${amount > 0 ? '+' : ''}${amount.toFixed(1)}`;
	}

	function teamCode(team) {
		return String(team.teamCode3 || '').toUpperCase();
	}

	function updateAsOfDate() {
		const date = RankingFetcher.getRankingDate(currentGender);
		asOfEl.textContent = date
			? `Ranking snapshot: ${formatDate(date, { year: 'numeric', month: 'long', day: 'numeric' })} · Source: Volleyball World`
			: 'Ranking snapshot date unavailable · Source: Volleyball World';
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

	function renderKpiCards(rankings) {
		const cards = [];
		if (rankings.length) {
			const top = rankings.find(team => Number(team.rank) === 1) || rankings[0];
			cards.push({
				key: 'top',
				label: 'Top Ranked',
				value: `${top.teamName} · ${top.rank}`,
				note: `${formatPoints(top.wrs)} points`,
				team: top
			});

			const climber = rankings.filter(team => Number(team.rankChange) > 0)
				.sort((a, b) => b.rankChange - a.rankChange)[0];
			cards.push({
				key: 'climber',
				label: 'Biggest Climber',
				value: climber ? `${climber.teamName} +${climber.rankChange}` : 'No movement',
				note: climber ? `Moved from ${climber.previousRank} to ${climber.rank}` : 'No upward changes this update',
				team: climber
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
				value: record ? `${record.teamName} · ${record.rank}` : (hasComparableHistory ? 'No new record' : 'Tracking starts now'),
				note: record
					? `New tracked best; previous high ${record.previousBest}`
					: (hasComparableHistory
						? 'No team beat its saved best this update'
						: `Rank records need two snapshots${historyStart ? `; tracking began ${formatDate(historyStart, { year: 'numeric', month: 'short' })}` : ''}`),
				team: record
			});

			const drop = rankings.filter(team => Number(team.rankChange) < 0)
				.sort((a, b) => a.rankChange - b.rankChange)[0];
			cards.push({
				key: 'drop',
				label: 'Biggest Drop',
				value: drop ? `${drop.teamName} ${drop.rankChange}` : 'No drops',
				note: drop ? `Moved from ${drop.previousRank} to ${drop.rank}` : 'No downward changes this update',
				team: drop
			});

			const pointLoss = rankings.filter(team => Number(team.pointChange) < 0)
				.sort((a, b) => a.pointChange - b.pointChange)[0];
			cards.push({
				key: 'lost',
				label: 'Most Points Lost',
				value: pointLoss ? `${pointLoss.teamName} ${formatSigned(pointLoss.pointChange)}` : 'No losses',
				note: pointLoss ? 'Largest points decrease this update' : 'No negative points changes this update',
				team: pointLoss
			});
		}

		kpiCardsEl.replaceChildren();
		cards.forEach(card => {
			const element = cloneTemplate('kpiCardTemplate');
			const flag = element.querySelector('.summary-flag');
			if (card.team?.flagUrl) {
				flag.src = card.team.flagUrl;
				flag.alt = `${card.team.teamName} flag`;
				flag.hidden = false;
			}
			element.querySelector('.summary-label').textContent = card.label;
			const value = element.querySelector('.summary-value');
			value.textContent = card.value;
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
		row.querySelector('.rank-value').textContent = team.rank;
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

	function smoothLinePath(coordinates) {
		if (!coordinates.length) return '';
		let path = `M ${coordinates[0].x.toFixed(2)} ${coordinates[0].y.toFixed(2)}`;
		for (let index = 0; index < coordinates.length - 1; index++) {
			const previous = coordinates[Math.max(0, index - 1)];
			const start = coordinates[index];
			const end = coordinates[index + 1];
			const next = coordinates[Math.min(coordinates.length - 1, index + 2)];
			const controlOne = {
				x: start.x + (end.x - previous.x) / 6,
				y: start.y + (end.y - previous.y) / 6
			};
			const controlTwo = {
				x: end.x - (next.x - start.x) / 6,
				y: end.y - (next.y - start.y) / 6
			};
			path += ` C ${controlOne.x.toFixed(2)} ${controlOne.y.toFixed(2)}, ${controlTwo.x.toFixed(2)} ${controlTwo.y.toFixed(2)}, ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
		}
		return path;
	}

	function renderHistoryChart(container, series, options = {}) {
		container.replaceChildren();
		const samples = (Array.isArray(series) ? series : [])
			.filter(point => Number.isFinite(Number(point.value)) && Number.isFinite(new Date(point.date).getTime()))
			.sort((a, b) => new Date(a.date) - new Date(b.date));
		if (!samples.length) {
			const empty = document.createElement('p');
			empty.className = 'chart-empty';
			empty.textContent = options.emptyText || 'No match point history is available.';
			container.append(empty);
			return;
		}

		const width = 1200;
		const height = 340;
		const pad = { top: 20, right: 24, bottom: 42, left: 58 };
		const plotWidth = width - pad.left - pad.right;
		const plotHeight = height - pad.top - pad.bottom;
		const values = samples.map(point => Number(point.value));
		let minimum = Math.min(...values);
		let maximum = Math.max(...values);
		const valuePadding = Math.max((maximum - minimum) * 0.08, 0.5);
		minimum -= valuePadding;
		maximum += valuePadding;
		if (minimum === maximum) {
			minimum -= 1;
			maximum += 1;
		}
		const firstTime = new Date(samples[0].date).getTime();
		const lastTime = new Date(samples[samples.length - 1].date).getTime();
		const coordinates = samples.map((point, index) => {
			const ratio = (Number(point.value) - minimum) / (maximum - minimum);
			return {
				x: samples.length === 1 || firstTime === lastTime
					? width / 2
					: pad.left + (new Date(point.date).getTime() - firstTime) / (lastTime - firstTime) * plotWidth,
				y: pad.top + (1 - ratio) * plotHeight,
				point
			};
		});

		const wrapper = document.createElement('div');
		wrapper.className = 'history-chart-wrap';
		const svg = createSvgElement('svg', {
			class: 'history-chart',
			viewBox: `0 0 ${width} ${height}`,
			role: 'group',
			'aria-label': options.label || 'Volleyball ranking history'
		});
		const chartColor = /^#[0-9a-f]{6}$/i.test(options.color || '') ? options.color : '#005fa9';
		svg.style.setProperty('--chart-color', chartColor);
		const tickCount = Math.min(5, Math.max(2, Math.ceil(maximum - minimum) + 1));
		const linePath = smoothLinePath(coordinates);
		if (coordinates.length > 1) {
			const first = coordinates[0];
			const last = coordinates[coordinates.length - 1];
			const area = createSvgElement('path', {
				class: 'chart-area',
				d: `${linePath} L ${last.x.toFixed(2)} ${(height - pad.bottom).toFixed(2)} L ${first.x.toFixed(2)} ${(height - pad.bottom).toFixed(2)} Z`,
				fill: chartColor
			});
			svg.append(area);
		}

		for (let index = 0; index < tickCount; index++) {
			const ratio = tickCount === 1 ? 0 : index / (tickCount - 1);
			const y = pad.top + ratio * plotHeight;
			const value = maximum - ratio * (maximum - minimum);
			svg.append(createSvgElement('line', {
				class: 'chart-grid-line',
				x1: pad.left,
				x2: width - pad.right,
				y1: y,
				y2: y
			}));
			const axisLabel = createSvgElement('text', {
				class: 'chart-axis-label chart-y-label',
				x: pad.left - 10,
				y: y + 3,
				'text-anchor': 'end'
			});
			axisLabel.textContent = value.toFixed(1);
			svg.append(axisLabel);
		}
		if (coordinates.length > 1) {
			const line = createSvgElement('path', {
				class: 'chart-line',
				d: linePath
			});
			svg.append(line);
		}

		const tooltip = document.createElement('div');
		tooltip.className = 'chart-tooltip';
		tooltip.hidden = true;
		tooltip.style.whiteSpace = 'pre-line';
		const interactivePoints = [];
		let activeNode = null;
		const hideTooltip = () => {
			tooltip.hidden = true;
			activeNode?.classList.remove('is-active');
			activeNode = null;
		};
		coordinates.forEach(({ x, y, point }) => {
			const pointChange = Number(point.increment);
			const tooltipLines = [
				formatDate(point.date, { year: 'numeric', month: 'short', day: 'numeric' }),
				`${formatPoints(point.value)} ranking points · ${formatSigned(pointChange)} pts`
			];
			if (point.opponent) {
				const result = point.result === 'W' ? 'Win' : (point.result === 'L' ? 'Loss' : 'Match');
				tooltipLines.push(`${result} vs ${point.opponent}${point.score ? ` · ${point.score}` : ''}`);
			}
			if (point.event) tooltipLines.push(point.event);
			const tooltipText = tooltipLines.join('\n');
			const node = createSvgElement('g', {
				class: 'chart-point',
				tabindex: 0,
				role: 'button',
				'aria-label': tooltipLines.join('; ')
			});
			const visibleNode = createSvgElement('circle', {
				class: 'chart-node',
				cx: x.toFixed(2),
				cy: y.toFixed(2),
				r: 2.5
			});
			const hitTarget = createSvgElement('circle', {
				class: 'chart-hit-target',
				cx: x.toFixed(2),
				cy: y.toFixed(2),
				r: 8
			});
			node.append(visibleNode, hitTarget);
			const showTooltip = () => {
				if (activeNode !== node) {
					activeNode?.classList.remove('is-active');
					node.classList.add('is-active');
					activeNode = node;
				}
				tooltip.textContent = tooltipText;
				tooltip.hidden = false;
				const left = x / width * wrapper.clientWidth;
				const top = y / height * wrapper.clientHeight - tooltip.offsetHeight - 12;
				tooltip.style.left = `${Math.max(0, Math.min(left, wrapper.clientWidth - tooltip.offsetWidth))}px`;
				tooltip.style.top = `${Math.max(0, Math.min(top, wrapper.clientHeight - tooltip.offsetHeight))}px`;
			};
			node.addEventListener('focus', showTooltip);
			node.addEventListener('click', showTooltip);
			node.addEventListener('blur', hideTooltip);
			interactivePoints.push({ x, y, showTooltip });
			svg.append(node);
		});
		svg.addEventListener('pointermove', event => {
			const pointer = svg.createSVGPoint();
			pointer.x = event.clientX;
			pointer.y = event.clientY;
			const chartPoint = pointer.matrixTransform(svg.getScreenCTM().inverse());
			let nearest = null;
			let nearestDistance = Infinity;
			interactivePoints.forEach(point => {
				const distance = (point.x - chartPoint.x) ** 2 + (point.y - chartPoint.y) ** 2;
				if (distance < nearestDistance) {
					nearest = point;
					nearestDistance = distance;
				}
			});
			if (nearest && nearestDistance <= 12 ** 2) nearest.showTooltip();
			else hideTooltip();
		});
		svg.addEventListener('pointerleave', hideTooltip);

		const firstLabel = createSvgElement('text', { class: 'chart-axis-label', x: pad.left, y: height - 8 });
		firstLabel.textContent = formatDate(samples[0].date, { year: 'numeric', month: 'short' });
		const lastLabel = createSvgElement('text', {
			class: 'chart-axis-label',
			x: width - pad.right,
			y: height - 8,
			'text-anchor': 'end'
		});
		lastLabel.textContent = formatDate(samples[samples.length - 1].date, { year: 'numeric', month: 'short' });
		svg.append(firstLabel, lastLabel);
		wrapper.append(svg, tooltip);
		container.append(wrapper);
	}

	function renderExpandedRow(team) {
		const row = cloneTemplate('expandedRowTemplate');
		const panel = row.querySelector('.expanded-panel');
		const code = teamCode(team);
		row.querySelector('.expanded-country-title').textContent = `${team.teamName} — recent results and history`;
		row.querySelector('.expanded-state').textContent = 'Loading team history...';
		row.querySelector('.fixture-list').innerHTML = '<div class="fixture-empty">Loading fixtures...</div>';
		row.querySelector('.points-chart').innerHTML = '<p class="chart-empty">Loading ranking point history...</p>';
		row.querySelector('.insight-grid').innerHTML = '<p class="chart-empty">Calculating recent match insights...</p>';
		row.querySelector('.insight-summary').textContent = '';
		row.querySelector('.history-tracking-note').textContent = '';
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

	function formatInsightMatch(match) {
		if (!match) return 'No qualifying match in this sample';
		const opponent = match.opponent ? `vs ${match.opponent}` : 'Match';
		return `${opponent} · ${formatDate(match.date, { year: 'numeric', month: 'short', day: 'numeric' })}`;
	}

	function renderRankingInsights(row, matches) {
		const insight = RankingAnalytics.summarize(matches, 10);
		const cards = [
			{
				label: 'Recent form',
				value: insight.sampleSize ? `${insight.wins}W–${insight.losses}L` : '—',
				note: `Last ${insight.sampleSize} recorded matches`
			},
			{
				label: 'Net point change',
				value: insight.sampleSize ? `${formatSigned(insight.pointChange)} pts` : '—',
				note: 'Combined match-point changes',
				className: insight.pointChange > 0 ? 'delta-positive' : (insight.pointChange < 0 ? 'delta-negative' : '')
			},
			{
				label: 'Best points gain',
				value: insight.bestGain ? `${formatSigned(insight.bestGain.increment)} pts` : '—',
				note: formatInsightMatch(insight.bestGain),
				className: insight.bestGain ? 'delta-positive' : ''
			},
			{
				label: 'Largest points loss',
				value: insight.largestLoss ? `${formatSigned(insight.largestLoss.increment)} pts` : '—',
				note: formatInsightMatch(insight.largestLoss),
				className: insight.largestLoss ? 'delta-negative' : ''
			}
		];
		const grid = row.querySelector('.insight-grid');
		grid.replaceChildren();
		cards.forEach(item => {
			const card = document.createElement('article');
			card.className = 'insight-card';
			const label = document.createElement('p');
			label.className = 'insight-label';
			label.textContent = item.label;
			const value = document.createElement('strong');
			value.className = 'insight-value';
			if (item.className) value.classList.add(item.className);
			value.textContent = item.value;
			const note = document.createElement('span');
			note.className = 'insight-note';
			note.textContent = item.note;
			card.append(label, value, note);
			grid.append(card);
		});
		row.querySelector('.insight-summary').textContent = insight.summary;
	}

	function getMatchYear(date) {
		return String(date || '').match(/^(\d{4})/)?.[1] || '';
	}

	function renderHistoryRangeControls(row, team, history, pointsSeries) {
		const cacheKey = `${currentGender}:${teamCode(team)}`;
		const yearCounts = new Map();
		pointsSeries.forEach(point => {
			const year = getMatchYear(point.date);
			if (year) yearCounts.set(year, (yearCounts.get(year) || 0) + 1);
		});
		const years = [...yearCounts.keys()].sort((a, b) => Number(b) - Number(a));
		const rememberedRange = historyRangeCache.get(cacheKey);
		const activeRange = rememberedRange === 'all' || years.includes(rememberedRange)
			? rememberedRange
			: (years[0] || 'all');
		historyRangeCache.set(cacheKey, activeRange);

		const controls = row.querySelector('.history-range-controls');
		controls.replaceChildren();
		const ranges = [
			{ value: 'all', label: 'All Time', count: pointsSeries.length },
			...years.map(year => ({ value: year, label: year, count: yearCounts.get(year) }))
		];
		ranges.forEach(range => {
			const button = document.createElement('button');
			button.className = 'history-range-button';
			button.type = 'button';
			button.dataset.range = range.value;
			button.setAttribute('aria-pressed', String(range.value === activeRange));
			button.setAttribute('aria-label', range.value === 'all'
				? `Show all ${range.count} recorded matches`
				: `Show ${range.count} matches from ${range.label}`);
			const label = document.createElement('span');
			label.textContent = range.label;
			const count = document.createElement('small');
			count.textContent = String(range.count);
			button.append(label, count);
			button.addEventListener('click', () => {
				historyRangeCache.set(cacheKey, range.value);
				renderHistoryCharts(row, team, history);
				row.querySelector(`[data-range="${range.value}"]`)?.focus();
			});
			controls.append(button);
		});

		const visibleSeries = activeRange === 'all'
			? pointsSeries
			: pointsSeries.filter(point => getMatchYear(point.date) === activeRange);
		return { activeRange, visibleSeries };
	}

	function renderHistoryCharts(row, team, history) {
		const pointsSeries = history.matches
			.map(match => ({ ...match, value: Number(match.points) }))
			.filter(point => Number.isFinite(point.value) && Number.isFinite(new Date(point.date).getTime()));
		const { activeRange, visibleSeries } = renderHistoryRangeControls(row, team, history, pointsSeries);

		renderHistoryChart(row.querySelector('.points-chart'), visibleSeries, {
			label: `${team.teamName} ranking points after matches${activeRange === 'all' ? '' : ` in ${activeRange}`}`,
			color: team.brandColor,
			emptyText: 'No match point history is available.'
		});

		const note = row.querySelector('.history-tracking-note');
		const matchDates = visibleSeries
			.map(match => new Date(match.date).getTime())
			.filter(Number.isFinite)
			.sort((a, b) => a - b);
		const matchRange = matchDates.length
			? `Showing ${visibleSeries.length} matches${activeRange === 'all' ? ` · ${formatDate(matchDates[0], { year: 'numeric', month: 'short' })}–${formatDate(matchDates[matchDates.length - 1], { year: 'numeric', month: 'short' })}` : ` in ${activeRange}`}. Hover a node to inspect its opponent, score, competition, and points change.`
			: 'No dated match points are available.';
		note.textContent = matchRange;
		renderRankingInsights(row, history.matches);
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
