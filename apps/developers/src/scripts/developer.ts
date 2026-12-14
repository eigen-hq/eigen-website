/**
 * Developer-Seite: Kopfzeile beim Scrollen (Glas, aktives Kapitel), Einblenden der Kapitel und
 * Abspielen ihrer Bilder, Kopieren des Install-Befehls, Pixelbild im Hero. Eine Seite ohne
 * Seitenwechsel: läuft einmal beim Laden.
 */
import { initPixels } from './pixels';
import { initWordmark } from './wordmark';

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.querySelector<HTMLElement>('.dev');

if (root) {
	// ---------- Kopfzeile: Glas erst, wenn etwas darunter liegt; aktives Kapitel hell ----------
	const nav = root.querySelector<HTMLElement>('[data-dev-nav]');
	const onScroll = () => nav?.toggleAttribute('data-scrolled', scrollY > 8);
	onScroll();
	addEventListener('scroll', onScroll, { passive: true });

	const links = [...root.querySelectorAll<HTMLAnchorElement>('.nav-links a')];
	if ('IntersectionObserver' in window && links.length) {
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					const link = links.find((a) => a.hash === `#${e.target.id}`);
					if (e.isIntersecting) links.forEach((a) => a.toggleAttribute('aria-current', a === link));
					else link?.removeAttribute('aria-current');
				}
			},
			{ rootMargin: '-45% 0px -50% 0px' },
		);
		links.forEach((a) => {
			const target = root.querySelector(a.hash);
			if (target) io.observe(target);
		});
	}

	// ---------- Einblenden: erst warten (unsichtbar), dann abspielen, sobald im Bild ----------
	// Was beim Laden schon zu sehen ist, bleibt stehen (kein Aufblitzen). Die Bilder der Kapitel spielen
	// ihren Ablauf über [data-reveal='wait'] → 'play' ab (Stile in components/visuals).
	if (!reduced && 'IntersectionObserver' in window) {
		const items = [...root.querySelectorAll<HTMLElement>('[data-reveal]')];
		const below = items.filter((el) => el.getBoundingClientRect().top > innerHeight * 0.9);
		below.forEach((el) => (el.dataset.reveal = 'wait'));
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (!e.isIntersecting) continue;
					(e.target as HTMLElement).dataset.reveal = 'play';
					io.unobserve(e.target);
				}
			},
			{ threshold: 0.2 },
		);
		below.forEach((el) => io.observe(el));
	}

	// ---------- Kopieren ----------
	root.querySelectorAll<HTMLButtonElement>('[data-dev-copy]').forEach((button) => {
		const status = button.querySelector<HTMLElement>('[data-dev-copy-status]');
		let timer = 0;
		button.addEventListener('click', async () => {
			const text = button.dataset.devCopy ?? '';
			try {
				await navigator.clipboard.writeText(text);
			} catch {
				const area = document.createElement('textarea');
				area.value = text;
				area.style.cssText = 'position:fixed;opacity:0';
				document.body.append(area);
				area.select();
				document.execCommand('copy');
				area.remove();
			}
			button.classList.add('is-done');
			if (status) status.textContent = 'Kopiert';
			clearTimeout(timer);
			timer = window.setTimeout(() => {
				button.classList.remove('is-done');
				if (status) status.textContent = '';
			}, 1800);
		});
	});

	const pixels = root.querySelector<HTMLCanvasElement>('[data-pixels]');
	if (pixels) initPixels(pixels);

	const wordmark = root.querySelector<HTMLCanvasElement>('[data-wordmark]');
	const foot = root.querySelector<HTMLElement>('[data-foot]');
	if (wordmark && foot) initWordmark(wordmark, foot);
}
