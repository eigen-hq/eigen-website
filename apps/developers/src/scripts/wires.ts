/**
 * Leitungen im Hero: von jeder markierten Manifest-Zeile rechtwinklig (wie auf dem Raster) zum
 * Eintrag, den die App dafür bekommt. Auf jeder läuft versetzt ein kurzes Licht in einer
 * Akzentfarbe (Stil in index.astro, .wires). Neu gezeichnet, wenn sich die Bühne ändert.
 */
const NS = 'http://www.w3.org/2000/svg';
const ACCENTS = ['green', 'blue', 'yellow', 'red'].map((c) => `var(--color-accent-${c}-on-dark)`);

export function initWires(stage: HTMLElement) {
	const svg = stage.querySelector<SVGSVGElement>('[data-wires]');
	const code = stage.querySelector<HTMLElement>('[data-code-host]');
	const win = code?.closest<HTMLElement>('.window');
	const gets = [...stage.querySelectorAll<HTMLElement>('[data-get]')];
	if (!svg || !code || !win || !gets.length) return () => {};

	const draw = () => {
		svg.replaceChildren();
		if (getComputedStyle(svg).display === 'none') return;
		const box = stage.getBoundingClientRect();
		const right = win.getBoundingClientRect().right - box.left;
		gets.forEach((get, i) => {
			const mark = get.dataset.get;
			const line = code.querySelector<HTMLElement>(`.line[data-mark~='${mark}']`);
			if (!line) return;
			const l = line.getBoundingClientRect();
			const g = get.getBoundingClientRect();
			const y1 = Math.round(l.top + l.height / 2 - box.top) + 0.5;
			const x2 = Math.round(g.left - box.left);
			const y2 = Math.round(g.top + g.height / 2 - box.top) + 0.5;
			// Senkrechte Stücke gestaffelt, damit sie nicht aufeinander liegen.
			const xm = Math.round(right + ((x2 - right) * (i + 1)) / (gets.length + 1)) + 0.5;
			const d = `M${right} ${y1}H${xm}V${y2}H${x2}`;
			const base = document.createElementNS(NS, 'path');
			base.setAttribute('d', d);
			base.setAttribute('class', 'wire');
			base.dataset.wire = mark;
			const beam = document.createElementNS(NS, 'path');
			beam.setAttribute('d', d);
			beam.setAttribute('class', 'beam');
			beam.style.stroke = ACCENTS[i % ACCENTS.length];
			beam.style.setProperty('--i', String(i));
			svg.append(base, beam);
			// Länge erst im Dokument messbar.
			beam.style.setProperty('--len', String(Math.ceil(base.getTotalLength())));
		});
	};

	const ro = new ResizeObserver(draw);
	ro.observe(stage);
	document.fonts?.ready.then(draw);
	// Nach dem Einblenden (Einträge kommen verschoben herein) noch einmal genau messen.
	stage.addEventListener('animationend', (e) => e.target !== stage && draw());
	draw();

	/** Leitung zum Eintrag hervorheben (oder keine). */
	return (mark?: string) => {
		svg.querySelectorAll<SVGPathElement>('.wire').forEach((p) => p.classList.toggle('is-on', p.dataset.wire === mark));
	};
}
