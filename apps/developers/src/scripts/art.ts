/**
 * Fläche hinter dem Footer, über die ganze Breite: ein Raster aus feinen Punkten, unten Hügel aus
 * der Wiese des Hero, darauf das Zeichen von Eigen aus demselben Foto. Alles liegt auf einem Raster;
 * die Zellengröße gibt das Zeichen vor (64 Zellen auf seine Breite, Platzhalter [data-art-mark]).
 * Farben aus dem Foto, mit einem 4×4-Bayer-Raster auf wenige Stufen gebracht (wie im Hero). Auch
 * die Kante der Hügel ist so gerastert: oben lösen sie sich in einzelne Pixel auf.
 *
 * Bewegung, nur solange der Footer zu sehen ist:
 * - Kommt er ins Fenster, wachsen die Zellen von unten nach oben heraus: erst die Hügel, dann das
 *   Zeichen.
 * - Danach geht ein leichter Wind über Hügel und Zeichen: die Helligkeit wandert in Wellen
 *   („Bewegung anhalten“ im Footer stellt ihn ab).
 * - Unter dem Cursor hellen Zellen und Punkte auf, überall im Footer.
 * Reduzierte Bewegung: gleich fertig, ohne Wind und Licht.
 */
import { isStill } from '@eigen/brand/still';

const MARK_CELLS = 64; // Zellen auf die Breite des Zeichens (32 Einheiten, also 2 je Einheit)
const GAP = 0.14; // Lücke zwischen den Zellen, Anteil der Zelle
const STEPS = 7; // Stufen je Farbkanal nach dem Raster
const GROW_MS = 2000; // bis die letzte Zelle zu wachsen beginnt
const CELL_MS = 420; // so lange wächst eine Zelle
const LIGHT = 180; // Radius des Lichts unter dem Cursor (CSS-Pixel)
const FADE = 7; // so viele Zeilen löst sich die Kante der Hügel auf
const HILL_DIM = 0.55; // Hügel dunkler als das Zeichen, damit es vorne steht

/** Das Zeichen (packages/brand/logo-mark.svg, 32 × 32). */
const MARK = [
	'M1 0H17A1 1 0 0 1 18 1V7A1 1 0 0 1 17 8H1A1 1 0 0 1 0 7V1A1 1 0 0 1 1 0Z',
	'M0 11C0 10.4477 0.447715 10 1 10H17C17.5523 10 18 10.4477 18 11V17C18 17.5523 17.5523 18 17 18H1C0.447715 18 0 17.5523 0 17V11Z',
	'M32 31C32 31.5523 31.5523 32 31 32H9C8.44772 32 8 31.5523 8 31V25C8 24.4477 8.44772 24 9 24H23C23.5523 24 24 23.5523 24 23V9C24 8.44772 24.4477 8 25 8H31C31.5523 8 32 8.44772 32 9V31Z',
];

/** 4×4-Bayer-Matrix, Werte 0 … 15. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
/** Fester Zufall je Zelle (gleich bei jedem Aufbau). */
const hash = (x: number, y: number) => {
	const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return s - Math.floor(s);
};

/** Farbe auf STEPS Stufen runden, die Schwelle kommt aus dem Bayer-Raster (Dithering). */
const dither = (r: number, g: number, b: number, x: number, y: number): [number, number, number] => {
	const t = (bayer(x, y) - 0.5) * 0.8;
	const q = (v: number) => {
		const s = (v / 255) * (STEPS - 1) + t;
		return Math.round(Math.min(STEPS - 1, Math.max(0, Math.round(s))) * (255 / (STEPS - 1)));
	};
	return [q(r), q(g), q(b)];
};

/** Foto als cols × rows Pixel, wie object-fit: cover; sy/sh wählen einen Streifen des Fotos. */
const sample = (img: HTMLImageElement, cols: number, rows: number, sy = 0, sh = 1) => {
	const c = document.createElement('canvas');
	c.width = cols;
	c.height = rows;
	const g = c.getContext('2d', { willReadFrequently: true })!;
	g.imageSmoothingQuality = 'high';
	const iw = img.naturalWidth;
	const ih = img.naturalHeight * sh;
	const scale = Math.max(cols / iw, rows / ih);
	const dw = iw * scale;
	const dh = ih * scale;
	g.drawImage(img, 0, img.naturalHeight * sy, iw, ih, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
	return g.getImageData(0, 0, cols, rows).data;
};

export function initArt(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d');
	const src = canvas.dataset.src;
	const foot = canvas.parentElement;
	const anchor = foot?.querySelector<HTMLElement>('[data-art-mark]');
	const block = foot?.querySelector<HTMLElement>('[data-art-block]');
	if (!ctx || !src || !foot || !anchor || !block) return;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const img = new Image();
	img.decoding = 'async';
	img.src = src;

	let w = 0; // Fläche in CSS-Pixeln
	let h = 0;
	let dpr = 1;
	let cell = 0; // Kante einer Zelle
	let ox = 0; // Versatz des Rasters, damit das Zeichen genau auf Zellen liegt
	let oy = 0;
	let cols = 0;
	let rows = 0;
	/** Gefüllte Zellen (Hügel und Zeichen), als flache Listen für schnelles Zeichnen. */
	let cx = new Int16Array(0);
	let cy = new Int16Array(0);
	let rgb = new Uint8Array(0);
	let delay = new Float32Array(0);
	let filled = new Uint8Array(0);
	/** Punkte ohne Licht, einmal je Aufbau gezeichnet. */
	const dots = document.createElement('canvas');
	let start = reduced ? -Infinity : Infinity; // Beginn des Wachsens
	let visible = false;
	let frame = 0;
	const light = { x: 0, y: 0, tx: 0, ty: 0, a: 0, on: false };

	const build = () => {
		w = foot.clientWidth;
		h = foot.clientHeight;
		dpr = Math.min(devicePixelRatio || 1, 2);
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		canvas.style.width = `${w}px`;
		canvas.style.height = `${h}px`;

		const f = foot.getBoundingClientRect();
		const a = anchor.getBoundingClientRect();
		const b = block.getBoundingClientRect();
		cell = a.width / MARK_CELLS;
		if (!cell) return;
		const ax = a.left - f.left;
		const ay = a.top - f.top;
		ox = (((ax % cell) + cell) % cell) - cell;
		oy = (((ay % cell) + cell) % cell) - cell;
		cols = Math.ceil((w - ox) / cell);
		rows = Math.ceil((h - oy) / cell);
		const mx = Math.round((ax - ox) / cell); // erste Spalte des Zeichens
		const my = Math.round((ay - oy) / cell);
		// Hügel nur im Streifen unter dem Inhalt, damit kein Text auf ihnen steht.
		const band = Math.max(0, rows - Math.ceil((b.bottom - f.top - oy) / cell) - 1);

		// Zeichen aufs Raster: jede Zelle zählt, die halb gefüllt ist.
		const mask = document.createElement('canvas');
		mask.width = mask.height = MARK_CELLS;
		const mc = mask.getContext('2d', { willReadFrequently: true })!;
		mc.scale(MARK_CELLS / 32, MARK_CELLS / 32);
		for (const d of MARK) mc.fill(new Path2D(d));
		const m = mc.getImageData(0, 0, MARK_CELLS, MARK_CELLS).data;
		const markPx = sample(img, MARK_CELLS, MARK_CELLS);
		// Für die Hügel nur der untere Teil des Fotos: die Wiese, ohne Himmel.
		const hillPx = band ? sample(img, cols, band, 0.5, 0.5) : new Uint8ClampedArray(0);

		filled = new Uint8Array(cols * rows);
		const xs: number[] = [];
		const ys: number[] = [];
		const cs: number[] = [];
		const ds: number[] = [];
		const add = (x: number, y: number, c: [number, number, number]) => {
			filled[y * cols + x] = 1;
			xs.push(x);
			ys.push(y);
			cs.push(c[0], c[1], c[2]);
			// Von unten nach oben, dazu etwas Zufall, damit es wächst statt wischt.
			ds.push(((rows - 1 - y) / rows) * GROW_MS * 0.8 + hash(x, y) * GROW_MS * 0.2);
		};

		// Hügel: überlagerte Wellen geben die Kontur, oben löst das Bayer-Raster sie auf. Unter dem
		// Fuß des Zeichens wölbt sich ein runder Hügel bis an seinen Rand: das Zeichen steht darauf.
		const dim = (v: number) => Math.round(v * HILL_DIM + 11 * (1 - HILL_DIM));
		const mid = mx + (MARK_CELLS * 5) / 8; // Mitte des Fußes (Einheiten 8 bis 32)
		const half = (MARK_CELLS * 3) / 8 + MARK_CELLS / 2; // halbe Breite des Hügels
		// Nur wenn das Zeichen unten im Inhalt steht (breit); schmal steht es mitten im Text.
		const onGround = Math.abs(a.bottom - b.bottom) < cell * 2;
		for (let x = 0; x < cols; x++) {
			const u = x / Math.max(1, cols);
			const wave = band * (0.42 + 0.16 * Math.sin(u * 5.1 + 1.7) + 0.1 * Math.sin(u * 13.3 + 3.4) + 0.04 * Math.sin(u * 31 + 1.7));
			const p = onGround ? Math.max(0, 1 - ((x - mid) / half) ** 2) : 0;
			const top = Math.max(wave, (band + FADE) * p);
			for (let r = 0; r < band; r++) {
				const depth = top - r; // Zeilen unter der Kontur
				if (depth <= 0 || (depth < FADE && depth / FADE < bayer(x, r))) continue;
				const y = rows - 1 - r;
				const n = (band - 1 - r) * cols + x;
				const [cr, cg, cb] = dither(hillPx[n * 4], hillPx[n * 4 + 1], hillPx[n * 4 + 2], x, y);
				add(x, y, [dim(cr), dim(cg), dim(cb)]);
			}
		}

		// Zeichen.
		for (let y = 0; y < MARK_CELLS; y++) {
			for (let x = 0; x < MARK_CELLS; x++) {
				const n = y * MARK_CELLS + x;
				const gx = mx + x;
				const gy = my + y;
				if (m[n * 4 + 3] <= 127 || gx < 0 || gy < 0 || gx >= cols || gy >= rows) continue;
				add(gx, gy, dither(markPx[n * 4], markPx[n * 4 + 1], markPx[n * 4 + 2], gx, gy));
			}
		}

		cx = Int16Array.from(xs);
		cy = Int16Array.from(ys);
		rgb = Uint8Array.from(cs);
		delay = Float32Array.from(ds);

		// Punkte überall, wo keine Zelle steht; einmal vorzeichnen, jedes Bild nur kopieren.
		dots.width = canvas.width;
		dots.height = canvas.height;
		const dc = dots.getContext('2d')!;
		dc.setTransform(dpr, 0, 0, dpr, 0, 0);
		dc.fillStyle = 'rgb(255 255 255 / 0.07)';
		const dot = Math.max(1, cell * 0.12);
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				if (filled[y * cols + x]) continue;
				dc.fillRect(ox + (x + 0.5) * cell - dot / 2, oy + (y + 0.5) * cell - dot / 2, dot, dot);
			}
		}
		draw(performance.now());
	};

	const draw = (now: number) => {
		if (!cell) return;
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		ctx.drawImage(dots, 0, 0);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		const inner = cell * (1 - GAP);
		const t = now - start;
		const lx = (light.x - ox) / cell;
		const ly = (light.y - oy) / cell;
		const r = LIGHT / cell;

		// Licht auf den Punkten: in der Nähe des Cursors heller und größer.
		if (light.a > 0.01) {
			const x0 = Math.max(0, Math.floor(lx - r));
			const x1 = Math.min(cols - 1, Math.ceil(lx + r));
			const y0 = Math.max(0, Math.floor(ly - r));
			const y1 = Math.min(rows - 1, Math.ceil(ly + r));
			for (let y = y0; y <= y1; y++) {
				for (let x = x0; x <= x1; x++) {
					if (filled[y * cols + x]) continue;
					const d = Math.hypot(x + 0.5 - lx, y + 0.5 - ly) / r;
					if (d >= 1) continue;
					const k = (1 - d) * (1 - d) * light.a;
					const s = Math.max(1, cell * (0.12 + 0.22 * k));
					ctx.fillStyle = `rgb(255 255 255 / ${(0.4 * k).toFixed(3)})`;
					ctx.fillRect(ox + (x + 0.5) * cell - s / 2, oy + (y + 0.5) * cell - s / 2, s, s);
				}
			}
		}

		for (let i = 0; i < cx.length; i++) {
			const x = cx[i];
			const y = cy[i];
			const grow = reduced ? 1 : ease(Math.min(1, Math.max(0, (t - delay[i]) / CELL_MS)));
			if (grow <= 0) continue;
			// Wind: eine helle Welle läuft schräg über Hügel und Zeichen.
			let glow = reduced || isStill() ? 0 : Math.max(0, Math.sin(now * 0.0011 - x * 0.16 + y * 0.07)) ** 3 * 0.14;
			if (light.a > 0.01) {
				const d = Math.hypot(x + 0.5 - lx, y + 0.5 - ly) / r;
				if (d < 1) glow += (1 - d) * (1 - d) * 0.3 * light.a;
			}
			const lift = (v: number) => Math.round(v + (255 - v) * glow);
			ctx.fillStyle = `rgb(${lift(rgb[i * 3])} ${lift(rgb[i * 3 + 1])} ${lift(rgb[i * 3 + 2])})`;
			const s = inner * grow;
			ctx.fillRect(ox + (x + 0.5) * cell - s / 2, oy + (y + 0.5) * cell - s / 2, s, s);
		}
	};

	// Läuft nur, solange der Footer zu sehen ist (Wind braucht jedes Bild ein neues Frame).
	const loop = (now: number) => {
		frame = 0;
		light.x += (light.tx - light.x) * 0.18;
		light.y += (light.ty - light.y) * 0.18;
		light.a += ((light.on ? 1 : 0) - light.a) * 0.12;
		draw(now);
		if (visible) frame = requestAnimationFrame(loop);
	};

	const imgReady =
		img.complete && img.naturalWidth ? Promise.resolve() : new Promise((done) => img.addEventListener('load', done, { once: true }));

	imgReady.then(() => {
		build();
		let size = `${w}x${h}`;
		new ResizeObserver(() => {
			if (`${foot.clientWidth}x${foot.clientHeight}` === size) return;
			build();
			size = `${w}x${h}`;
		}).observe(foot);
		if (reduced) return;

		new IntersectionObserver(
			(entries) => {
				visible = entries.some((e) => e.isIntersecting);
				if (visible && start === Infinity) start = performance.now();
				if (visible && !frame) frame = requestAnimationFrame(loop);
			},
			{ threshold: 0.15 },
		).observe(foot);

		if (!matchMedia('(hover: hover)').matches) return;
		foot.addEventListener(
			'pointermove',
			(e) => {
				const f = foot.getBoundingClientRect();
				light.tx = e.clientX - f.left;
				light.ty = e.clientY - f.top;
				if (!light.on) {
					light.x = light.tx;
					light.y = light.ty;
				}
				light.on = true;
			},
			{ passive: true },
		);
		foot.addEventListener('pointerleave', () => (light.on = false));
	});
}
