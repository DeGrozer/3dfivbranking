(function(global) {
	function summarize(matches, limit = 10) {
		const ordered = (Array.isArray(matches) ? matches : [])
			.filter(match => Number.isFinite(new Date(match.date).getTime()))
			.sort((a, b) => new Date(a.date) - new Date(b.date));
		const sampleSize = Math.max(1, Math.floor(Number(limit) || 10));
		const recent = ordered.slice(-sampleSize);
		const wins = recent.filter(match => match.result === 'W').length;
		const losses = recent.filter(match => match.result === 'L').length;
		const pointChange = recent.reduce((total, match) => {
			const increment = Number(match.increment);
			return total + (Number.isFinite(increment) ? increment : 0);
		}, 0);
		const gains = recent.filter(match => Number(match.increment) > 0)
			.sort((a, b) => Number(b.increment) - Number(a.increment));
		const lossesByPoints = recent.filter(match => Number(match.increment) < 0)
			.sort((a, b) => Number(a.increment) - Number(b.increment));
		const resultsCount = wins + losses;

		let summary;
		if (!recent.length) {
			summary = 'No match records are available to calculate insights.';
		} else if (!resultsCount) {
			summary = `The last ${recent.length} recorded matches show ${pointChange >= 0 ? 'a gain' : 'a loss'} of ${Math.abs(pointChange).toFixed(1)} ranking points.`;
		} else {
			summary = `Across the last ${recent.length} matches: ${wins} win${wins === 1 ? '' : 's'}, ${losses} loss${losses === 1 ? '' : 'es'}, and ${pointChange >= 0 ? '+' : ''}${pointChange.toFixed(1)} ranking points.`;
		}

		return {
			sampleSize: recent.length,
			wins,
			losses,
			pointChange,
			bestGain: gains[0] || null,
			largestLoss: lossesByPoints[0] || null,
			summary
		};
	}

	global.RankingAnalytics = Object.freeze({ summarize });
})(window);
