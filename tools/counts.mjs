import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = 'https://mediatheka.eu';
const endpoint = 'https://ffmetric.uber.space/v1/count';
const browser = await chromium.launch();

async function visit(url, { referer, signals = {}, blocked = false } = {}) {
	const page = await browser.newPage();
	const requests = [];
	const errors = [];
	page.on('pageerror', error => errors.push(error));
	await page.context().addCookies([{
		url: endpoint, name: 'test', value: 'private', secure: true, sameSite: 'None',
	}]);
	await page.addInitScript(properties => {
		for (const [key, value] of Object.entries(properties))
			Object.defineProperty(navigator, key, { value });
	}, signals);
	await page.route('**/*', route => {
		const request = route.request();
		if (request.resourceType() === 'fetch' || request.method() !== 'GET') {
			requests.push(request);
			if (blocked) return route.abort();
			return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': origin } });
		}
		const { pathname } = new URL(request.url());
		if (request.isNavigationRequest() && request.url().startsWith('https://github.com/'))
			return route.fulfill({ contentType: 'text/html', body: 'Destination' });
		if (request.isNavigationRequest()) return route.fulfill({ path: '_site/index.html' });
		if (['/gallery.js', '/counts.js', '/style.css'].includes(pathname))
			return route.fulfill({ path: '_site' + pathname });
		return route.abort();
	});
	await page.goto(url, { referer, waitUntil: 'networkidle' });
	return { page, requests, errors };
}

try {
	const { page, requests, errors } = await visit(origin + '/?private=test#secret', {
		referer: 'https://github.com/private?q=secret',
	});
	assert.equal(requests.length, 1, 'one pageview');
	// Keep the document open to observe every click, including nested elements.
	await page.evaluate(() => document.addEventListener('click', event => event.preventDefault()));
	await page.locator('nav img.github').click();
	await page.locator('#install a.primary').click();
	await page.getByText('Mediatheka plugin', { exact: true }).click();
	await page.getByText('Mediatheka on GitHub', { exact: false }).click();
	await page.getByRole('link', { name: 'installation guide', exact: true }).click();
	await page.getByText('Licence and credits').click();
	await page.getByRole('link', { name: 'TubeArchivist', exact: true }).click();
	await page.locator('.hero a.primary').click();
	assert.deepEqual(requests.map(request => request.postDataJSON()), [
		{ path: '/', width: '1024-1439' }, { action: 'github' }, { action: 'install' }, { action: 'plugin' },
		{ action: 'github' }, { action: 'install' },
	].map(event => ({ site: 'mediatheka', referrer: 'github.com', platform: 'desktop', ...event })));
	for (const request of requests) {
		assert.equal(request.url(), endpoint);
		assert.equal(request.method(), 'POST');
		const headers = await request.allHeaders();
		assert.equal(headers['content-type'], 'text/plain');
		assert.equal(headers.referer, undefined);
		assert.equal(headers.cookie, undefined);
	}
	assert.deepEqual(await page.evaluate(() => [document.cookie, localStorage.length, sessionStorage.length]), ['', 0, 0]);
	assert.deepEqual(errors, []);

	for (const [referer, referrer] of [
		[undefined, 'direct'], ['https://www.google.com/search?q=private', 'google.com'],
		['https://duckduckgo.com/?q=private', 'duckduckgo.com'],
	]) {
		const visitResult = await visit(origin, { referer, signals: { userAgentData: null } });
		assert.deepEqual(visitResult.requests.map(request => request.postDataJSON()), [
			{ site: 'mediatheka', path: '/', width: '1024-1439', platform: 'other', referrer },
		]);
		await visitResult.page.close();
	}

	for (const [url, signals] of [
		['https://preview.example.com/'], [origin + '/private'], [origin + ':8443/'],
		[origin, { doNotTrack: '1' }], [origin, { globalPrivacyControl: true }],
	]) {
		const excluded = await visit(url, { signals });
		await excluded.page.locator('nav img.github').click();
		assert.equal(excluded.requests.length, 0);
		assert.deepEqual(excluded.errors, []);
		await excluded.page.close();
	}

	const blocked = await visit(origin + '/index.html', {
		blocked: true, referer: 'https://github.com.example.com/private',
		signals: { userAgentData: { mobile: true } },
	});
	assert.deepEqual(blocked.requests.map(request => request.postDataJSON()), [
		{ site: 'mediatheka', path: '/', width: '1024-1439', platform: 'mobile', referrer: 'other' },
	]);
	await blocked.page.getByRole('button', { name: 'Video player' }).click();
	assert.equal(await blocked.page.locator('#shot').getAttribute('alt'), 'Video player paused on a wildflower with playback controls visible');
	await blocked.page.locator('#install a.primary').click();
	assert.equal(blocked.page.url(), 'https://github.com/Mediatheka/Mediatheka#install');
	assert.equal(blocked.requests.length, 2);
	assert.deepEqual(blocked.errors, []);
	console.log('Website counts and privacy checks passed');
} finally {
	await browser.close();
}
