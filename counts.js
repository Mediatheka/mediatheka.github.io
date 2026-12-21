(() => {
	if (location.origin !== 'https://mediatheka.eu' || !['/', '/index.html'].includes(location.pathname)) return;
	if (navigator.globalPrivacyControl || ['1', 'yes'].includes(navigator.doNotTrack) || window.doNotTrack === '1') return;

	const source = document.referrer && new URL(document.referrer).hostname.replace(/^www\./, '');
	const referrer = !document.referrer ? 'direct'
		: ['github.com', 'google.com', 'duckduckgo.com'].includes(source) ? source : 'other';
	const mobile = navigator.userAgentData?.mobile;
	const platform = mobile === undefined ? 'other' : mobile ? 'mobile' : 'desktop';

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
	count({ path: '/' });
	document.addEventListener('click', event => {
		const action = actions.get(event.target.closest('a')?.href);
		if (action) count({ action });
	});
})();
