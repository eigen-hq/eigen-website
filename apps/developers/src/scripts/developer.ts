/**
 * Developer-Seite: Einblenden beim Scrollen, Kopfzeile beim Scrollen, Ablauf im Hero
 * (Manifest-Zeile ↔ was die App bekommt), Schritte und Dateien im Manifest-Kapitel, Kopieren des
 * Install-Befehls. Eine Seite ohne Seitenwechsel: läuft einmal beim Laden.
 */
import { initGrid } from './grid';
import { scramble } from './scramble';
import { initWires } from './wires';
import { initDither } from './dither';
import { initHeroTree } from './heroTree';

const onPage = (init: (signal: AbortSignal) => void) => init(new AbortController().signal);

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

onPage((signal) => {
	const root = document.querySelector<HTMLElement>('.dev');
	if (!root) return;

	// ---------- Kopfzeile: Glas erst, wenn etwas darunter liegt; aktives Kapitel hell ----------
	const nav = root.querySelector<HTMLElement>('[data-dev-nav]');
	const onScroll = () => nav?.toggleAttribute('data-scrolled', scrollY > 8);
	onScroll();
	addEventListener('scroll', onScroll, { passive: true, signal });

	const links = [...root.querySelectorAll<HTMLAnchorElement>('.nav-links a')];
	if ('IntersectionObserver' in window && links.length) {
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (!e.isIntersecting) continue;
					links.forEach((a) => a.toggleAttribute('aria-current', a.hash === `#${e.target.id}`));
				}
			},
			{ rootMargin: '-45% 0px -50% 0px' },
		);
		links.forEach((a) => {
			const target = root.querySelector(a.hash);
			if (target) io.observe(target);
		});
		signal.addEventListener('abort', () => io.disconnect());
	}

	// ---------- Einblenden: erst unscharf warten, dann abspielen, sobald im Bild ----------
	if (!reduced() && 'IntersectionObserver' in window) {
		const items = root.querySelectorAll<HTMLElement>('[data-dev-reveal]');
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					const el = e.target as HTMLElement;
					if (el.dataset.devReveal !== 'wait') {
						el.dataset.devReveal = 'wait';
						if (!e.isIntersecting) continue;
						void el.offsetWidth; // Ausgangszustand anwenden, dann direkt abspielen
						el.dataset.devReveal = 'play';
						el.querySelectorAll<HTMLElement>('[data-scramble]').forEach((t, i) => setTimeout(() => scramble(t), 200 + i * 80));
						io.unobserve(el);
						continue;
					} else if (e.isIntersecting) {
						el.dataset.devReveal = 'play';
					} else continue;
					el.querySelectorAll<HTMLElement>('[data-scramble]').forEach((t, i) => setTimeout(() => scramble(t), 200 + i * 80));
					io.unobserve(el);
				}
			},
			{ threshold: 0.15 },
		);
		items.forEach((el) => io.observe(el));
		signal.addEventListener('abort', () => io.disconnect());
	}

	// ---------- Hero: Zeile für Zeile, was die App bekommt ----------
	const demo = root.querySelector<HTMLElement>('[data-hero-demo]');
	const heroCode = demo?.querySelector<HTMLElement>('[data-code-host]');
	const gets = [...(demo?.querySelectorAll<HTMLElement>('[data-get]') ?? [])];
	let playing = false;
	const wire = demo ? initWires(demo) : () => {};
	const show = (get?: HTMLElement) => {
		gets.forEach((g) => g.classList.toggle('is-on', g === get));
		wire(get?.dataset.get);
		if (!heroCode) return;
		if (get) heroCode.dataset.active = get.dataset.get;
		else delete heroCode.dataset.active;
	};
	if (demo && heroCode && gets.length) {
		if (reduced()) {
			gets.forEach((g) => g.classList.add('is-done'));
			demo.dataset.play = 'done';
		} else {
			playing = true;
			demo.dataset.play = 'wait';
			let i = 0;
			const step = () => {
				if (signal.aborted || !playing) return;
				const get = gets[i];
				if (!get) {
					playing = false;
					show();
					demo.dataset.play = 'done';
					return;
				}
				show(get);
				get.classList.add('is-done');
				i += 1;
				window.setTimeout(step, 650);
			};
			window.setTimeout(step, 1100);
		}
		// Danach (oder beim Eingreifen): Zeile zum Eintrag unter Maus oder Fokus.
		const takeOver = () => {
			if (!playing) return;
			playing = false;
			gets.forEach((g) => g.classList.add('is-done'));
			demo.dataset.play = 'done';
		};
		// Auch über die Zeilen im Code: Zeile zeigt ihren Eintrag.
		heroCode.querySelectorAll<HTMLElement>('.line[data-mark]').forEach((line) => {
			const get = gets.find((g) => line.dataset.mark?.split(' ').includes(g.dataset.get ?? ''));
			if (!get) return;
			line.addEventListener('pointerenter', () => (takeOver(), show(get)), { signal });
			line.addEventListener('pointerleave', () => !playing && show(), { signal });
		});
		gets.forEach((g) => {
			const on = () => (takeOver(), show(g));
			g.addEventListener('pointerenter', on, { signal });
			g.addEventListener('focus', on, { signal });
			g.addEventListener('pointerleave', () => !playing && show(), { signal });
			g.addEventListener('blur', () => !playing && show(), { signal });
		});
	}

	// ---------- Manifest: Schritt hebt Zeilen hervor, Tabs wechseln die Datei ----------
	const manifest = root.querySelector<HTMLElement>('[data-manifest]');
	if (manifest) {
		const tabs = [...manifest.querySelectorAll<HTMLButtonElement>('[data-tab]')];
		const panes = [...manifest.querySelectorAll<HTMLElement>('[data-pane]')];
		const steps = [...manifest.querySelectorAll<HTMLButtonElement>('[data-step]')];
		const yaml = manifest.querySelector<HTMLElement>('[data-pane="yaml"]');
		const openTab = (name: string) => {
			tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === name)));
			panes.forEach((p) => p.classList.toggle('is-on', p.dataset.pane === name));
		};
		tabs.forEach((t) => t.addEventListener('click', () => openTab(t.dataset.tab ?? 'yaml'), { signal }));
		steps.forEach((s) =>
			s.addEventListener(
				'click',
				() => {
					steps.forEach((o) => o.setAttribute('aria-pressed', String(o === s)));
					openTab('yaml');
					if (yaml && s.dataset.step) yaml.dataset.active = s.dataset.step;
				},
				{ signal },
			),
		);
	}

	// ---------- Kopieren ----------
	root.querySelectorAll<HTMLButtonElement>('[data-dev-copy]').forEach((button) => {
		const status = button.querySelector<HTMLElement>('[data-dev-copy-status]');
		let timer = 0;
		button.addEventListener(
			'click',
			async () => {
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
			},
			{ signal },
		);
	});
});


const grid = document.querySelector<HTMLCanvasElement>('[data-grid]');
if (grid) {
	initGrid(grid);
	// Raster nur oben (Hero) und unten (Footer): dazwischen blendet es aus, damit die Kapitel Luft haben.
	const top = document.querySelector<HTMLElement>('.top');
	const foot = document.querySelector<HTMLElement>('footer');
	const fade = () => {
		const vh = innerHeight;
		const heroEnd = top ? top.offsetTop + top.offsetHeight : vh;
		const footStart = foot ? foot.getBoundingClientRect().top + scrollY : Infinity;
		const inHero = Math.max(0, heroEnd - scrollY) / vh;
		const inFoot = Math.max(0, scrollY + vh - footStart) / vh;
		grid.style.opacity = String(Math.min(1, Math.max(inHero, inFoot) * 1.4));
	};
	fade();
	addEventListener('scroll', fade, { passive: true });
	addEventListener('resize', fade, { passive: true });
}


const heroTree = document.querySelector<HTMLCanvasElement>('[data-hero-tree]');
if (heroTree) initHeroTree(heroTree);


// ---------- Karten mit Lichtrand: Position des Cursors als --mx/--my (Stil: global.css) ----------
const spots = document.querySelectorAll<HTMLElement>('[data-spot]');
if (spots.length && matchMedia('(hover: hover)').matches) {
	addEventListener(
		'pointermove',
		(e) => {
			for (const el of spots) {
				const r = el.getBoundingClientRect();
				// Nur Karten in Reichweite rechnen: der Schein reicht etwas über den Rand hinaus.
				if (e.clientY < r.top - 200 || e.clientY > r.bottom + 200) continue;
				el.style.setProperty('--mx', `${e.clientX - r.left}px`);
				el.style.setProperty('--my', `${e.clientY - r.top}px`);
			}
		},
		{ passive: true },
	);
}

document.querySelectorAll<HTMLElement>('[data-dither]').forEach(initDither);
