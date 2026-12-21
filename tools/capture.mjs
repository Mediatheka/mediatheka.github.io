import assert from 'node:assert/strict';
import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { demoRoute } from './demo.mjs';

const [app, dist] = process.argv.slice(2);
assert(app && dist, 'Expected application checkout and frontend build directory');
const { createPreviewServer } = await import(
	pathToFileURL(resolve(app, 'frontend/tests/new-ui-browser-server.mjs'))
);
const preview = createPreviewServer({ dist: resolve(dist), videoCount: 12 });
const views = {
	videos: ['videos/', 'New York from above'],
	player: ['video/local-video/', 'Wildflowers in the mountain breeze'],
	channel: ['channel/UC_LOCAL_FIXTURE/', 'Across the lake by rowboat'],
	books: ['audiobooks/', 'The Secret Garden'],
};
const output = '_site';
await mkdir(output + '/images', { recursive: true });
for (const file of [
	'index.html',
	'gallery.js',
	'counts.js',
	'style.css',
	'favicon.svg',
	'CNAME',
	'CREDITS.md',
	'.nojekyll',
])
	await copyFile(file, output + '/' + file);
for (const file of await readdir('images'))
	if (file.endsWith('.png')) await copyFile('images/' + file, output + '/images/' + file);

async function capture(browser, origin, theme, mobile) {
	const width = mobile ? 390 : 1320,
		height = mobile ? 830 : 782;
	const page = await browser.newPage({
		viewport: { width, height },
		deviceScaleFactor: 1.5,
		colorScheme: theme,
		hasTouch: mobile,
		reducedMotion: 'reduce',
		locale: 'en-GB',
		timezoneId: 'UTC',
	});
	page.setDefaultTimeout(8000);
	const cdp = await page.context().newCDPSession(page);
	const errors = [];
	page.on('pageerror', (e) => errors.push(e.message));
	page.on('response', (r) => {
		if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname);
	});
	await page.route('**/*', (route) => demoRoute(route, origin));
	await page.addInitScript((theme) => localStorage.setItem('theme', theme), theme);
	for (const [name, [path, ready]] of Object.entries(views)) {
		const file = name + (mobile ? '-mobile-' : '-') + theme + '.webp';
		console.log(file);
		await page.goto(origin + '/' + path);
		await page
			.getByText(ready, { exact: true })
			.first()
			.waitFor()
			.catch(async (error) => {
				console.error(errors, (await page.locator('body').innerText()).slice(0, 600));
				throw error;
			});
		if (name === 'player') {
			await page.waitForFunction(() => document.querySelector('video')?.readyState >= 2);
			await page
				.locator('video')
				.first()
				.evaluate((v) => {
					v.pause();
					v.currentTime = 2.2;
				});
			await page.waitForFunction(() => {
				const v = document.querySelector('video');
				return !v.seeking && v.videoWidth && v.readyState >= 2;
			});
		}
		await page.waitForLoadState('networkidle');
		await page.evaluate(async () => {
			await document.fonts.ready;
			await Promise.all(
				[...document.images]
					.filter((img) => img.getBoundingClientRect().top < innerHeight)
					.map((img) => img.decode()),
			);
		});
		assert.deepEqual(errors, []);
		assert.equal(
			await page.locator('html').evaluate((el) => el.classList.contains('dark')),
			theme === 'dark',
		);
		assert.equal(await page.locator('main [role=alert]').count(), 0);
		assert.doesNotMatch(await page.locator('main').innerText(), /fixture|unhandled|\bNaN\b|could not load/i);
		// The gallery caption labels the demo. Keep the fixture warning on the live preview.
		await page.locator('[aria-label="Local fixture mode"]').evaluate((el) => (el.hidden = true));
		const { data } = await cdp.send('Page.captureScreenshot', {
			format: 'webp',
			quality: 88,
			captureBeyondViewport: true,
			clip: { x: 0, y: 0, width, height, scale: 1.5 },
		});
		await writeFile(output + '/images/' + file, Buffer.from(data, 'base64'));
	}
	await page.close();
}

async function gallery(browser) {
	const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' });
	await page.goto(pathToFileURL(resolve(output, 'index.html')).href);
	for (const mobile of [true, false]) {
		await page.setViewportSize({ width: mobile ? 390 : 1200, height: 630 });
		for (const theme of ['dark', 'light']) {
			await page.locator('#theme').click();
			for (const name of Object.keys(views)) {
				await page.locator('#views [value="' + name + '"]').click();
				const [src, w, h] = await page.locator('#shot').evaluate(async (img) => {
					await img.decode();
					return [img.getAttribute('src'), img.naturalWidth, img.naturalHeight];
				});
				assert.deepEqual(
					[src, w, h],
					[
						'images/' + name + (mobile ? '-mobile-' : '-') + theme + '.webp',
						...(mobile ? [585, 1245] : [1980, 1173]),
					],
				);
			}
		}
	}
	await page.locator('#views [value=videos]').click();
	await page.addStyleTag({
		content:
			'nav,.primary,.migration-link,#views{display:none}header{justify-content:center}.brand{font-size:30px}.hero{padding:0 0 12px}h1{font-size:60px}.frame{max-width:1040px}',
	});
	await page.locator('#shot').evaluate((img) => img.decode());
	await page.screenshot({ path: output + '/images/preview.jpg', quality: 92 });
}
const browser = await chromium.launch();
try {
	const { port } = await preview.listen(0);
	const origin = 'http://127.0.0.1:' + port;
	const response = await fetch(origin + '/api/audiobooks/settings/', {
		method: 'PUT',
		headers: { origin, 'content-type': 'application/json' },
		body: JSON.stringify({ enabled: true }),
	});
	assert(response.ok, 'Could not enable demo audiobooks');
	for (const theme of ['light', 'dark'])
		for (const mobile of [false, true]) await capture(browser, origin, theme, mobile);
	await gallery(browser);
} finally {
	await browser.close();
	await preview.close();
}
