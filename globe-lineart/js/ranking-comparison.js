(function() {
	const genderFilter = document.getElementById('genderFilter');
	const confederationFilter = document.getElementById('confederationFilter');
	const dateFilter = document.getElementById('dateFilter');
	const teamSearch = document.getElementById('teamSearch');
	const chartContainer = document.getElementById('chartContainer');
	const sourceDate = document.getElementById('sourceDate');
	const teamCount = document.getElementById('teamCount');
	const selectedTeam = document.getElementById('selectedTeam');
	const confederations = {
		CEV: { name: 'Europe' },
		AVC: { name: 'Asia' },
		NORCECA: { name: 'North & Central America' },
		CSV: { name: 'South America' },
		CAVB: { name: 'Africa' },
		FIVB: { name: 'International' }
	};
	let rankings = [];
	let currentDate = '';

	function createSvg(name, attributes = {}) {
		const element = document.createElementNS('http://www.w3.org/2000/svg', name);
		Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, String(value)));
		return element;
	}

	function formatDate(date) {
		const parsed = new Date(`${date}T00:00:00`);
		return Number.isNaN(parsed.getTime())
			? date
			: parsed.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
	}

	function getHistoryDates(teams) {
		const dates = new Set(currentDate ? [currentDate.slice(0, 10)] : []);
		teams.forEach(team => {
			(team.rankHistory || []).forEach(point => {
				if (point.date) dates.add(String(point.date).slice(0, 10));
			});
		});
		return Array.from(dates).sort();
	}

	function renderDateOptions(teams) {
		const previous = dateFilter.value;
		const dates = getHistoryDates(teams);
		dateFilter.replaceChildren();
		dates.slice().reverse().forEach(date => {
			const option = document.createElement('option');
			option.value = date;
			option.textContent = formatDate(date);
			dateFilter.append(option);
		});
		if (dates.includes(previous)) dateFilter.value = previous;
		else dateFilter.value = dates[dates.length - 1] || '';
	}

	function historicalRecord(team, date) {
		const match = (team.rankHistory || []).find(point => String(point.date || '').slice(0, 10) === date);
		if (match) {
			return {
				rank: Number(match.rank),
				points: Number(match.points)
			};
		}
		if (date === currentDate.slice(0, 10)) {
			return { rank: Number(team.rank), points: Number(team.wrs) };
		}
		return null;
	}

	function filteredRecords() {
		const date = dateFilter.value;
		const confederation = confederationFilter.value;
		const term = teamSearch.value.trim().toLowerCase();
		return rankings.map(team => ({
			team,
			record: historicalRecord(team, date)
		})).filter(({ team, record }) => {
			if (!record || !Number.isFinite(record.rank) || !Number.isFinite(record.points)) return false;
			if (confederation !== 'all' && team.confederationCode !== confederation) return false;
			return !term || `${team.teamName} ${team.teamCode3}`.toLowerCase().includes(term);
		});
	}

	function setSelected({ team, record }, date) {
		const confederation = confederations[team.confederationCode]?.name || team.confederationName || 'Confederation unavailable';
		selectedTeam.textContent = `${team.teamName} (${team.teamCode3}) · Rank ${record.rank} · ${record.points.toFixed(2)} points · ${confederation} · ${formatDate(date)}`;
	}

	function renderChart() {
		const date = dateFilter.value;
		const records = filteredRecords();
		teamCount.textContent = `${records.length} ${records.length === 1 ? 'team' : 'teams'}`;
		chartContainer.replaceChildren();
		if (!records.length) {
			const message = document.createElement('p');
			message.className = 'chart-message';
			message.textContent = 'No saved ranking records match these filters.';
			chartContainer.append(message);
			return;
		}

		const width = 1100;
		const height = 620;
		const margin = { top: 28, right: 34, bottom: 76, left: 86 };
		const plotWidth = width - margin.left - margin.right;
		const plotHeight = height - margin.top - margin.bottom;
		const ranks = records.map(({ record }) => record.rank);
		const points = records.map(({ record }) => record.points);
		const maxRank = Math.max(2, Math.ceil(Math.max(...ranks) / 10) * 10);
		let minPoints = Math.floor(Math.min(...points) / 25) * 25;
		let maxPoints = Math.ceil(Math.max(...points) / 25) * 25;
		if (minPoints === maxPoints) {
			minPoints -= 25;
			maxPoints += 25;
		}
		const xFor = rank => margin.left + ((maxRank - rank) / (maxRank - 1)) * plotWidth;
		const yFor = value => margin.top + (1 - (value - minPoints) / (maxPoints - minPoints)) * plotHeight;
		const wrapper = document.createElement('div');
		wrapper.className = 'chart-wrap';
		const svg = createSvg('svg', {
			class: 'comparison-chart',
			viewBox: `0 0 ${width} ${height}`,
			role: 'group',
			'aria-label': `National team rank versus ranking points for ${formatDate(date)}`
		});

		const tickCount = 5;
		for (let index = 0; index <= tickCount; index++) {
			const ratio = index / tickCount;
			const y = margin.top + ratio * plotHeight;
			const value = maxPoints - ratio * (maxPoints - minPoints);
			svg.append(createSvg('line', {
				class: 'chart-grid',
				x1: margin.left,
				x2: width - margin.right,
				y1: y,
				y2: y
			}));
			const label = createSvg('text', {
				class: 'chart-label',
				x: margin.left - 12,
				y: y + 4,
				'text-anchor': 'end'
			});
			label.textContent = value.toFixed(0);
			svg.append(label);
		}

		for (let index = 0; index <= tickCount; index++) {
			const rank = Math.round(maxRank - index / tickCount * (maxRank - 1));
			const x = xFor(rank);
			svg.append(createSvg('line', {
				class: 'chart-grid',
				x1: x,
				x2: x,
				y1: margin.top,
				y2: height - margin.bottom
			}));
			const label = createSvg('text', {
				class: 'chart-label',
				x,
				y: height - margin.bottom + 22,
				'text-anchor': 'middle'
			});
			label.textContent = String(rank);
			svg.append(label);
		}

		svg.append(
			createSvg('line', {
				class: 'chart-axis',
				x1: margin.left,
				x2: width - margin.right,
				y1: height - margin.bottom,
				y2: height - margin.bottom
			}),
			createSvg('line', {
				class: 'chart-axis',
				x1: margin.left,
				x2: margin.left,
				y1: margin.top,
				y2: height - margin.bottom
			})
		);
		const xTitle = createSvg('text', {
			class: 'chart-label axis-title',
			x: margin.left + plotWidth / 2,
			y: height - 20,
			'text-anchor': 'middle'
		});
		xTitle.textContent = 'World ranking position (1 = highest)';
		const yTitle = createSvg('text', {
			class: 'chart-label axis-title',
			x: 20,
			y: margin.top + plotHeight / 2,
			'text-anchor': 'middle',
			transform: `rotate(-90 20 ${margin.top + plotHeight / 2})`
		});
		yTitle.textContent = 'Ranking points';
		svg.append(xTitle, yTitle);

		const tooltip = document.createElement('div');
		tooltip.className = 'chart-tooltip';
		tooltip.hidden = true;
		records.forEach(item => {
			const { team, record } = item;
			const color = /^#[0-9a-f]{6}$/i.test(team.brandColor || '') ? team.brandColor : '#687887';
			const node = createSvg('circle', {
				class: 'team-node',
				cx: xFor(record.rank),
				cy: yFor(record.points),
				r: 5,
				fill: color,
				tabindex: 0,
				role: 'button',
				'aria-label': `${team.teamName}, rank ${record.rank}, ${record.points.toFixed(2)} points`
			});
			const title = createSvg('title');
			title.textContent = `${team.teamName} · Rank ${record.rank} · ${record.points.toFixed(2)} points`;
			node.append(title);
			const show = () => {
				setSelected(item, date);
				tooltip.textContent = `${team.teamName} · Rank ${record.rank} · ${record.points.toFixed(2)} pts`;
				tooltip.hidden = false;
				const chartRect = chartContainer.getBoundingClientRect();
				const svgRect = svg.getBoundingClientRect();
				const left = svgRect.left - chartRect.left + xFor(record.rank) / width * svgRect.width;
				const top = svgRect.top - chartRect.top + yFor(record.points) / height * svgRect.height - tooltip.offsetHeight - 8;
				tooltip.style.left = `${Math.max(0, Math.min(left, chartContainer.clientWidth - tooltip.offsetWidth - 8))}px`;
				tooltip.style.top = `${Math.max(0, Math.min(top, chartContainer.clientHeight - tooltip.offsetHeight - 8))}px`;
			};
			node.addEventListener('pointerenter', show);
			node.addEventListener('focus', show);
			node.addEventListener('focusin', show);
			node.addEventListener('click', show);
			node.addEventListener('keydown', event => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					show();
				}
			});
			node.addEventListener('pointerleave', () => { tooltip.hidden = true; });
			node.addEventListener('blur', () => { tooltip.hidden = true; });
			svg.append(node);
		});
		wrapper.append(svg, tooltip);
		chartContainer.append(wrapper);
	}

	function renderConfederations(teams) {
		const current = confederationFilter.value;
		const codes = Array.from(new Set(teams.map(team => team.confederationCode).filter(Boolean))).sort();
		confederationFilter.replaceChildren();
		const all = document.createElement('option');
		all.value = 'all';
		all.textContent = 'All confederations';
		confederationFilter.append(all);
		codes.forEach(code => {
			const option = document.createElement('option');
			option.value = code;
			option.textContent = confederations[code]?.name || code;
			confederationFilter.append(option);
		});
		confederationFilter.value = codes.includes(current) ? current : 'all';
	}

	async function loadRankings() {
		chartContainer.innerHTML = '<p class="chart-message">Loading rankings…</p>';
		const gender = genderFilter.value;
		try {
			rankings = await RankingFetcher.getAllRankings(gender);
			currentDate = String(RankingFetcher.getRankingDate(gender) || '').slice(0, 10);
			sourceDate.textContent = currentDate
				? `Snapshot ${formatDate(currentDate)} · Source: Volleyball World`
				: 'Ranking snapshot date unavailable · Source: Volleyball World';
			renderConfederations(rankings);
			renderDateOptions(rankings);
			renderChart();
		} catch (error) {
			console.error('Failed to load ranking comparison data:', error);
			sourceDate.textContent = 'Ranking data could not be loaded.';
			teamCount.textContent = '';
			chartContainer.innerHTML = '<p class="chart-message">Rankings are temporarily unavailable. Please try again.</p>';
		}
	}

	genderFilter.addEventListener('change', () => void loadRankings());
	confederationFilter.addEventListener('change', renderChart);
	dateFilter.addEventListener('change', renderChart);
	teamSearch.addEventListener('input', renderChart);
	void loadRankings();
})();
