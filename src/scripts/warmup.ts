/**
 * Der erste Seitenwechsel (z. B. Home → Anmelden) ruckelte: Die Zielseite lädt ihr CSS, ihre
 * Skripte und Icons erst, wenn der Wechsel schon läuft, und der Browser verarbeitet sie mitten
 * in der Animation. Das Vorladen beim Überfahren (astro.config) holt nur das HTML.
 * Darum im Leerlauf nach jedem Seitenaufbau: verlinkte Seiten holen und ihre Dateien vorab
 * laden (Skripte schon übersetzt, Icons schon dekodiert). Danach läuft schon der erste Wechsel
 * wie jeder weitere.
 */
const warmed = new Set<string>();

function hasLink(href: string) {
	return [...document.querySelectorAll<HTMLLinkElement | HTMLScriptElement>('link[href], script[src]')].some(
		(el) => ('href' in el ? el.href : el.src) === href,
	);
}

function addLink(rel: string, href: string, as?: string) {
	if (hasLink(href)) return;
	const link = document.createElement('link');
	link.rel = rel;
	link.href = href;
	if (as) link.as = as;
	document.head.append(link);
}

async function warm(path: string) {
	if (warmed.has(path)) return;
	warmed.add(path);
	const base = new URL(path, location.href);
	const html = await fetch(base).then((r) => (r.ok ? r.text() : ''), () => '');
	if (!html) return;
	const doc = new DOMParser().parseFromString(html, 'text/html');
	const abs = (value: string | null) => (value ? new URL(value, base).href : '');
	doc.querySelectorAll('script[type="module"][src]').forEach((s) => addLink('modulepreload', abs(s.getAttribute('src'))));
	doc.querySelectorAll('link[rel="stylesheet"][href]').forEach((l) => addLink('preload', abs(l.getAttribute('href')), 'style'));
	doc.querySelectorAll('img[src]:not([srcset])').forEach((i) => {
		const img = new Image();
		img.src = abs(i.getAttribute('src'));
		img.decode().catch(() => {});
	});
	// Kursive Schrift (z. B. „@eigen-mail“ auf SignUp) lädt der Browser erst, wenn sie zu sehen
	// ist – mitten im Wechsel, der Text springt dann einmal um. Darum auch sie vorab laden.
	const italic = [...doc.querySelectorAll('em, i')].map((el) => el.textContent ?? '').join('');
	if (italic.trim()) {
		const family = getComputedStyle(document.body).fontFamily;
		document.fonts.load(`italic 400 16px ${family}`, italic).catch(() => {});
	}
}

function warmLinkedPages() {
	const paths = new Set<string>();
	for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="/"]')) {
		const url = new URL(a.href);
		if (url.origin === location.origin && url.pathname !== location.pathname) paths.add(url.pathname);
	}
	paths.forEach((p) => void warm(p));
}

document.addEventListener('astro:page-load', () => {
	if ('requestIdleCallback' in window) requestIdleCallback(warmLinkedPages, { timeout: 3000 });
	else setTimeout(warmLinkedPages, 1200);
});
