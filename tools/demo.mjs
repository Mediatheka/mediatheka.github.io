import { readFile } from 'node:fs/promises';

const samples = [
	['Alpine Journal', 'A morning in the Dolomites'],
	['After Hours', 'Tokyo after midnight'],
	['Blue Planet', 'How ocean waves form'],
	['City Walks', 'New York from above'],
	['Forest Notes', 'Into the old growth forest'],
	['Orbital', 'Earth from the space station'],
	['Slow Travel', 'Across the lake by rowboat'],
	['Night Sky', 'Photographing the Milky Way'],
	['Woodland', 'The hidden life of forests'],
	['High Country', 'Above the clouds at sunrise'],
	['Northbound', 'Walking the Scottish Highlands'],
	['Road Atlas', 'On the road in Utah'],
];
const books = [
	['The Time Machine', 'H. G. Wells'],
	['The Lost World', 'Arthur Conan Doyle'],
	['The Secret Garden', 'Frances Hodgson Burnett'],
	['Treasure Island', 'Robert Louis Stevenson'],
	['The Invisible Man', 'H. G. Wells'],
	['The Blue Castle', 'L. M. Montgomery'],
	['The Jungle Book', 'Rudyard Kipling'],
	['The Call of the Wild', 'Jack London'],
];
const image = (i) => '/demo/' + i + '.jpg';
const flower = await readFile(new URL('./demo/flower.webm', import.meta.url));
function channel(template, i = 0) {
	return {
		...template,
		channel_id: i ? 'channel' + i : 'UC_LOCAL_FIXTURE',
		channel_name: samples[i][0],
		channel_thumb_url: image(i),
		channel_banner_url: image(9),
		channel_description: '',
		channel_subscribed: i % 3 !== 1,
		channel_followed: i % 2 === 0,
	};
}
function video(template, i, channelIndex = i) {
	const duration = 793 + 281 * i;
	const progress = [0, 1, 2, 7, 11].includes(i) ? 23 + (i % 5) * 15 : 0;
	return {
		...template,
		youtube_id: 'demoVideo' + i,
		title: samples[i][1],
		channel: channel(template.channel, channelIndex),
		vid_thumb_url: image(i),
		published: '2026-11-' + (28 - i),
		vid_type: 'videos',
		active: true,
		player: {
			watched: i === 5,
			duration,
			duration_str: new Date(duration * 1000).toISOString().slice(11, 19),
			position: Math.round((duration * progress) / 100),
			progress,
		},
	};
}

// Use the app's local preview API for the schema, authentication and settings.
// Only the public demo content differs from the integration fixtures.
export async function demoRoute(route, origin) {
	const url = new URL(route.request().url());
	if (url.origin !== origin) return route.abort();
	const path = url.pathname;
	if (/^\/demo\/(?:[0-9]|1[01])\.jpg$/.test(path)) return route.fulfill({ path: 'tools' + path });
	if (path === '/media/flower.webm') {
		const start = Number(
			route
				.request()
				.headers()
				.range?.match(/^bytes=(\d+)-/)?.[1] ?? 0,
		);
		return route.fulfill({
			status: 206,
			contentType: 'video/webm',
			body: flower.subarray(start),
			headers: {
				'accept-ranges': 'bytes',
				'content-range': `bytes ${start}-${flower.length - 1}/${flower.length}`,
			},
		});
	}
	if (!path.startsWith('/api/')) return route.continue();
	if (
		path.endsWith('/sponsorblock/') ||
		path === '/api/task/errors/' ||
		path === '/api/video/local-video/nav/'
	)
		return route.fulfill({ json: [] });
	if (path === '/api/channel/request/pending/') return route.fulfill({ json: { data: [] } });
	const cover = path.match(/^\/api\/audiobooks\/([1-8])\/cover\/$/);
	if (cover) return route.fulfill({ path: 'tools' + image(Number(cover[1]) + 2) });
	const response = await route.fetch({ maxRedirects: 0 });
	if (!response.ok() || !response.headers()['content-type']?.includes('application/json'))
		return route.fulfill({ response });
	let data = await response.json();
	switch (path) {
		case '/api/video/': {
			const scoped = url.searchParams.has('channel');
			const order = scoped
				? [6, 7, 10, 9, 4, 0, 8, 2, 11, 3]
				: url.searchParams.get('watch') === 'continue'
					? [0, 1, 2, 7, 11]
					: [3, 4, 5, 11, 6, 9, 10, 8, 0, 1, 2, 7];
			data.data = order.map((i) => video(data.data[0], i, scoped ? 0 : i));
			data.paginate.total_hits = order.length;
			break;
		}
		case '/api/channel/UC_LOCAL_FIXTURE/':
			data = channel(data);
			break;
		case '/api/channel/UC_LOCAL_FIXTURE/aggs/':
			Object.assign(data, {
				total_items: { value: 10 },
				total_size: { value: 13600000000 },
				total_duration: { value: 20575, value_str: '5h 42m' },
			});
			break;
		case '/api/video/local-video/':
			Object.assign(data, {
				title: 'Wildflowers in the mountain breeze',
				media_url: '/media/flower.webm',
				channel: channel(data.channel),
				media_size: flower.length,
				description: 'A close look at the first flowers of summer.',
				playlist: [],
				tags: [],
				vid_thumb_url: image(4),
				player: { duration: 5, progress: 40, position: 2, watched: false, duration_str: '0:05' },
				streams: [{ type: 'video', index: 0, codec: 'vp8', width: 960, height: 540 }],
			});
			break;
		case '/api/video/local-video/similar/':
			data = [0, 4, 6, 7, 8].map((i) => video(data[0], i, 0));
			break;
		case '/api/audiobooks/':
		case '/api/audiobooks/continue/':
			data.books = books
				.slice(0, path.endsWith('/continue/') ? 2 : books.length)
				.map(([title, author], i) => ({
					...data.books[0],
					id: i + 1,
					title,
					author,
					cover_url: image([1, 9, 8, 2, 3, 7, 4, 0][i]),
					channel_name: 'Open Books',
					series: null,
					volume: null,
					narrator: null,
					progress:
						i < 2 ? { ...data.books[0].progress, position: 7100 * (i + 1), listened: 7100 * (i + 1) } : null,
				}));
			break;
	}
	return route.fulfill({ response, json: data });
}
