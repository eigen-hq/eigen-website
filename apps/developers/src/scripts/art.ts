/**
 * Bild im Footer: das Zeichen von Eigen, gebaut aus der Hügelwiese des Hero. Das Zeichen liegt auf
 * einem Raster aus GRID × GRID Zellen; jede Zelle im Zeichen trägt die Farbe des Fotos an dieser
 * Stelle, mit einem 4×4-Bayer-Raster auf wenige Stufen gebracht (wie das Pixelbild im Hero). Oben
 * in den zwei Balken steht der Himmel, unten im Winkel die Wiese: ein eigenes Stück Land.
 * Außerhalb des Zeichens nur feine Punkte, damit das Raster zu sehen ist.
 *
 * Bewegung, nur solange das Bild zu sehen ist:
 * - Kommt es ins Fenster, wachsen die Zellen von unten nach oben heraus (leicht versetzt).
 * - Danach geht ein leichter Wind über das Zeichen: die Helligkeit wandert in Wellen.
 * - Unter dem Cursor hellen die Zellen auf wie im Hero.
 * Reduzierte Bewegung: gleich fertig, ohne Wind und Licht.
 */
const GRID = 64; // Zellen je Seite (Zeichen: 32 Einheiten, also 2 Zellen je Einheit)
const GAP = 0.14; // Lücke zwischen den Zellen, Anteil der Zelle
const STEPS = 7; // Stufen je Farbkanal nach dem Raster
const GROW_MS = 1500; // bis die letzte Zelle zu wachsen beginnt
const CELL_MS = 420; // so lange wächst eine Zelle
const LIGHT = 150; // Radius des Lichts unter dem Cursor (CSS-Pixel)

/** Das Zeichen (packages/brand/logo-mark.svg, 32 × 32). */
const MARK = [
	'M1 0H17A1 1 0 0 1 18 1V7A1 1 0 0 1 17 8H1A1 1 0 0 1 0 7V1A1 1 0 0 1 1 0Z',
	'M0 11C0 10.4477 0.447715 10 1 10H17C17.5523 10 18 10.4477 18 11V17C18 17.5523 17.5523 18 17 18H1C0.447715 18 0 17.5523 0 17V11Z',
	'M32 31C32 31.5523 31.5523 32 31 32H9C8.44772 32 8 31.5523 8 31V25C8 24.4477 8.44772 24 9 24H23C23.5523 24 24 23.5523 24 23V9C24 8.44772 24.4477 8 25 8H31C31.5523 8 32 8.44772 32 9V31Z',
];

/** 4×4-Bayer-Matrix, Werte 0 … 15. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

const ease = (t: number) => 1 - Math.pow(1 - t, 3);
/** Fester Zufall je Zelle (gleich bei jedem Aufbau). */
const hash = (x: number, y: number) => {
	const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return s - Math.floor(s);
};

export function initArt(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d');
	const src = canvas.dataset.src;
	if (!ctx || !src) return;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const img = new Image();
	img.decoding = 'async';
	img.src = src;

	let size = 0; // Kantenlänge in CSS-Pixeln
	let dpr = 1;
	let inMark = new Uint8Array(0);
	let color: [number, number, number][] = [];
	let delay = new Float32Array(0);
	let start = reduced ? -Infinity : Infinity; // Beginn des Wachsens
	let visible = false;
	let frame = 0;
	const light = { x: 0, y: 0, tx: 0, ty: 0, a: 0, on: false };

	/** Farbe auf STEPS Stufen runden, die Schwelle kommt aus dem Bayer-Raster (Dithering). */
	const dither = (r: number, g: number, b: number, x: number, y: number): [number, number, number] => {
		const t = ((BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16 - 0.5) * 0.8;
		const q = (v: number) => {
			const s = (v / 255) * (STEPS - 1) + t;
			return Math.round(Math.min(STEPS - 1, Math.max(0, Math.round(s))) * (255 / (STEPS - 1)));
		};
		return [q(r), q(g), q(b)];
	};

	const build = () => {
		size = canvas.parentElement!.clientWidth;
		dpr = Math.min(devicePixelRatio || 1, 2);
		canvas.style.width = canvas.style.height = `${size}px`;
		canvas.width = canvas.height = Math.round(size * dpr);

		// Zeichen aufs Raster: Pfade doppelt so groß zeichnen, jede Zelle zählt, die halb gefüllt ist.
		const mask = document.createElement('canvas');
		mask.width = mask.height = GRID;
		const mc = mask.getContext('2d', { willReadFrequently: true })!;
		mc.scale(GRID / 32, GRID / 32);
		for (const d of MARK) mc.fill(new Path2D(d));
		const m = mc.getImageData(0, 0, GRID, GRID).data;

		// Foto aufs Raster, wie object-fit: cover.
		const grid = document.createElement('canvas');
		grid.width = grid.height = GRID;
		const gc = grid.getContext('2d', { willReadFrequently: true })!;
		gc.imageSmoothingQuality = 'high';
		const scale = Math.max(GRID / img.naturalWidth, GRID / img.naturalHeight);
		const dw = img.naturalWidth * scale;
		const dh = img.naturalHeight * scale;
		gc.drawImage(img, (GRID - dw) / 2, (GRID - dh) / 2, dw, dh);
		const px = gc.getImageData(0, 0, GRID, GRID).data;

		inMark = new Uint8Array(GRID * GRID);
		color = new Array(GRID * GRID);
		delay = new Float32Array(GRID * GRID);
		for (let y = 0; y < GRID; y++) {
			for (let x = 0; x < GRID; x++) {
				const n = y * GRID + x;
				inMark[n] = m[n * 4 + 3] > 127 ? 1 : 0;
				color[n] = dither(px[n * 4], px[n * 4 + 1], px[n * 4 + 2], x, y);
				// Von unten nach oben, dazu etwas Zufall, damit es wächst statt wischt.
				delay[n] = ((GRID - 1 - y) / GRID) * GROW_MS * 0.8 + hash(x, y) * GROW_MS * 0.2;
			}
		}
		draw(performance.now());
	};

	const draw = (now: number) => {
		if (!size) return;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, size, size);
		const cell = size / GRID;
		const inner = cell * (1 - GAP);
		const t = now - start;
		const cx = light.x / cell;
		const cy = light.y / cell;
		const r = LIGHT / cell;

		// Feine Punkte außerhalb des Zeichens.
		ctx.fillStyle = 'rgb(255 255 255 / 0.07)';
		const dot = Math.max(1, cell * 0.12);
		for (let y = 0; y < GRID; y++) {
			for (let x = 0; x < GRID; x++) {
				if (inMark[y * GRID + x]) continue;
				ctx.fillRect((x + 0.5) * cell - dot / 2, (y + 0.5) * cell - dot / 2, dot, dot);
			}
		}

		for (let y = 0; y < GRID; y++) {
			for (let x = 0; x < GRID; x++) {
				const n = y * GRID + x;
				if (!inMark[n]) continue;
				const grow = reduced ? 1 : ease(Math.min(1, Math.max(0, (t - delay[n]) / CELL_MS)));
				if (grow <= 0) continue;
				// Wind: eine helle Welle läuft schräg über das Zeichen.
				const wind = reduced ? 0 : Math.max(0, Math.sin(now * 0.0011 - x * 0.16 + y * 0.07)) ** 3 * 0.14;
				let glow = wind;
				if (light.a > 0.01) {
					const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
					if (d < 1) glow += (1 - d) * (1 - d) * 0.3 * light.a;
				}
				const [cr, cg, cb] = color[n];
				const lift = (v: number) => Math.round(v + (255 - v) * glow);
				ctx.fillStyle = `rgb(${lift(cr)} ${lift(cg)} ${lift(cb)})`;
				const s = inner * grow;
				ctx.fillRect((x + 0.5) * cell - s / 2, (y + 0.5) * cell - s / 2, s, s);
			}
		}
	};

	// Läuft nur, solange das Bild zu sehen ist (Wind braucht jedes Bild ein neues Frame).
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
		let width = size;
		new ResizeObserver(() => {
			if (canvas.parentElement!.clientWidth === width) return;
			build();
			width = size;
		}).observe(canvas.parentElement!);
		if (reduced) return;

		new IntersectionObserver(
			(entries) => {
				visible = entries.some((e) => e.isIntersecting);
				if (visible && start === Infinity) start = performance.now();
				if (visible && !frame) frame = requestAnimationFrame(loop);
			},
			{ threshold: 0.25 },
		).observe(canvas);

		if (!matchMedia('(hover: hover)').matches) return;
		canvas.addEventListener(
			'pointermove',
			(e) => {
				const b = canvas.getBoundingClientRect();
				light.tx = e.clientX - b.left;
				light.ty = e.clientY - b.top;
				if (!light.on) {
					light.x = light.tx;
					light.y = light.ty;
				}
				light.on = true;
			},
			{ passive: true },
		);
		canvas.addEventListener('pointerleave', () => (light.on = false));
	});
}
