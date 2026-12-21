(() => {
	if (location.origin !== 'https://mediatheka.eu' || !['/', '/index.html'].includes(location.pathname)) return;
	if (navigator.globalPrivacyControl || ['1', 'yes'].includes(navigator.doNotTrack) || window.doNotTrack === '1') return;

	const source = document.referrer && new URL(document.referrer).hostname.replace(/^www\./, '');
	const referrer = !document.referrer ? 'direct'
		: ['github.com', 'google.com', 'duckduckgo.com'].includes(source) ? source : 'other';
	const mobile = navigator.userAgentData?.mobile;
	const platform = mobile === undefined ? 'other' : mobile ? 'mobile' : 'desktop';

	function screenBand() {
		const width = window.screen?.width;
		if (!Number.isFinite(width) || width <= 0) return 'unknown';
		if (width < 480) return 'under-480';
		if (width < 768) return '480-767';
		if (width < 1024) return '768-1023';
		if (width < 1440) return '1024-1439';
		if (width < 1920) return '1440-1919';
		return '1920-plus';
	}

	function count(event) {
		fetch('https://ffmetric.uber.space/v1/count', {
			method: 'POST',
			headers: { 'Content-Type': 'text/plain' },
			body: JSON.stringify({ site: 'mediatheka', referrer, platform, ...event }),
			credentials: 'omit',
			referrerPolicy: 'no-referrer',
			redirect: 'error',
			keepalive: true,
		}).catch(() => {}); // Counting is optional, including when a blocker rejects the request.
	}

	const actions = new Map([
		['https://github.com/Mediatheka', 'github'],
		['https://github.com/Mediatheka/Mediatheka', 'github'],
		['https://github.com/Mediatheka/Mediatheka#install', 'install'],
		['https://github.com/Mediatheka/jellyfin-plugin-mediatheka#install', 'plugin'],
	]);
	count({ path: '/', width: screenBand() });
	document.addEventListener('click', event => {
		const action = actions.get(event.target.closest('a')?.href);
		if (action) count({ action });
	});
})();
