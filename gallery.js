const root = document.documentElement;
const theme = document.querySelector('#theme');
const system = matchMedia('(prefers-color-scheme: dark)');
const mobile = matchMedia('(max-width: 640px)');
const shot = document.querySelector('#shot');
const buttons = document.querySelectorAll('#views button');
let choice;
try { choice = localStorage.getItem('theme'); } catch {}
let selected = buttons[0];

function render() {
	const dark = choice ? choice === 'dark' : system.matches;
	root.dataset.theme = dark ? 'dark' : 'light';
	theme.setAttribute('aria-label', dark ? 'Use light theme' : 'Use dark theme');
	for (const button of buttons) button.setAttribute('aria-pressed', button === selected);
	const file = selected.value + (mobile.matches ? '-mobile' : '');
	shot.src = 'images/' + file + '-' + root.dataset.theme + '.webp';
	shot.parentElement.href = shot.src;
	shot.alt = selected.dataset.description;
	document.querySelector('#caption').textContent = selected.dataset.caption;
}
for (const button of buttons) button.onclick = () => {
	selected = button;
	render();
};
theme.onclick = () => {
	choice = root.dataset.theme === 'light' ? 'dark' : 'light';
	try { localStorage.setItem('theme', choice); } catch {}
	render();
};
system.onchange = mobile.onchange = render;
render();
