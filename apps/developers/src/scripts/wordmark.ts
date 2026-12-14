/**
 * Großer Schriftzug „Eigen“ unten im Footer, gebaut aus eckigen Pixeln in den Farben der Hügelwiese
 * aus dem Hero: die Seite endet mit demselben Bild, mit dem sie anfängt. Kommt der Footer ins Bild,
 * setzen sich die Pixel in einer festen Streuordnung (Bayer) zusammen. Unter dem Cursor hellen sie
 * leicht auf wie im Hero. Reduzierte Bewegung: gleich fertig, ohne Licht.
 *
 * Breite: immer die volle Breite des Footers. Passt der Footer damit nicht ganz ins Fenster, scrollt
 * er normal statt aufgedeckt zu werden (Footer.astro, .is-reveal).
 */
const MAX_COLS = 112; // Pixel über die volle Breite des Schriftzugs (schmal: weniger, sonst zu fein)
const CELL_MIN = 7; // kleinste Pixelgröße in CSS-Pixeln
const BUILD_MS = 900;
const LIGHT = 120; // Radius des Lichts, in CSS-Pixeln

/** 4×4-Bayer-Matrix: Reihenfolge, in der die Pixel erscheinen (0 zuerst). */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function initWordmark(canvas: HTMLCanvasElement, footer: HTMLElement) {
	const ctx = canvas.getContext('2d');
	const src = canvas.dataset.src;
	const text = canvas.dataset.text ?? 'Eigen';
	if (!ctx || !src) return;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const img = new Image();
	img.decoding = 'async';
	img.src = src;

	let COLS = MAX_COLS;
	let cells: { x: number; y: number; c: string; o: number }[] = [];
	let cell = 10;
	let dpr = 1;
	let shown = reduced ? 1 : 0; // 0 … 1: Anteil der Pixel, die schon stehen
	const light = { x: 0, y: 0, tx: 0, ty: 0, a: 0, on: false };
	let frame = 0;

	const draw = () => {
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		const s = cell * dpr;
		const gap = Math.max(1, Math.round(dpr)); // feine Fuge zwischen den Pixeln
		for (const p of cells) {
			if (p.o / 16 >= shown) continue;
			ctx.fillStyle = p.c;
			ctx.fillRect(p.x * s, p.y * s, s - gap, s - gap);
		}
		if (light.a < 0.01) return;
		const cx = light.x / cell;
		const cy = light.y / cell;
		const r = LIGHT / cell;
		ctx.fillStyle = '#fff';
		for (const p of cells) {
			if (p.o / 16 >= shown) continue;
			const d = Math.hypot(p.x + 0.5 - cx, p.y + 0.5 - cy) / r;
			if (d >= 1) continue;
			ctx.globalAlpha = (1 - d) * (1 - d) * 0.35 * light.a;
			ctx.fillRect(p.x * s, p.y * s, s - gap, s - gap);
		}
		ctx.globalAlpha = 1;
	};

	/** Schrift auf ein Raster rechnen: welche Zellen gehören zum Schriftzug, welche Farbe haben sie. */
	const build = () => {
		const family = getComputedStyle(canvas).fontFamily;
		const weight = getComputedStyle(canvas).fontWeight;
		const probe = document.createElement('canvas').getContext('2d')!;
		probe.font = `${weight} 100px ${family}`;
		const m = probe.measureText(text);
		const inkW = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
		const inkH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
		const ratio = inkH / inkW;

		// Immer über die volle Breite. Aufgedeckt wird nur, wenn der Footer damit ins Fenster passt.
		const width = canvas.parentElement!.clientWidth;
		COLS = Math.max(40, Math.min(MAX_COLS, Math.floor(width / CELL_MIN)));
		cell = width / COLS;
		const rows = Math.ceil(COLS * ratio) + 1;
		dpr = Math.min(devicePixelRatio || 1, 2);
		canvas.style.width = `${COLS * cell}px`;
		canvas.style.height = `${rows * cell}px`;
		canvas.width = Math.round(COLS * cell * dpr);
		canvas.height = Math.round(rows * cell * dpr);

		// Maske: Schrift in COLS × rows, eine Zelle zählt, wenn sie mehr als halb bedeckt ist.
		const mask = document.createElement('canvas');
		mask.width = COLS;
		mask.height = rows;
		const mc = mask.getContext('2d', { willReadFrequently: true })!;
		const size = (100 * COLS) / inkW;
		mc.font = `${weight} ${size}px ${family}`;
		mc.fillStyle = '#fff';
		mc.fillText(text, (m.actualBoundingBoxLeft * size) / 100, (m.actualBoundingBoxAscent * size) / 100);
		const alpha = mc.getImageData(0, 0, COLS, rows).data;

		// Farben: die Wiese auf dasselbe Raster (Fläche füllend), etwas aufgehellt fürs Schwarz.
		const tint = document.createElement('canvas');
		tint.width = COLS;
		tint.height = rows;
		const tc = tint.getContext('2d', { willReadFrequently: true })!;
		const scale = Math.max(COLS / img.naturalWidth, rows / img.naturalHeight);
		const dw = img.naturalWidth * scale;
		const dh = img.naturalHeight * scale;
		tc.drawImage(img, (COLS - dw) / 2, (rows - dh) / 2, dw, dh);
		const color = tc.getImageData(0, 0, COLS, rows).data;

		cells = [];
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < COLS; x++) {
				const i = (y * COLS + x) * 4;
				if (alpha[i + 3] < 128) continue;
				const lift = (v: number) => Math.round(v + (255 - v) * 0.18);
				cells.push({
					x,
					y,
					c: `rgb(${lift(color[i])} ${lift(color[i + 1])} ${lift(color[i + 2])})`,
					o: BAYER[(y % 4) * 4 + (x % 4)],
				});
			}
		}
		draw();
		// Aufdecken nur, wenn der ganze Footer ins Fenster passt (Footer.astro, .is-reveal).
		footer.classList.toggle('is-reveal', innerWidth >= 760 && footer.offsetHeight <= innerHeight);
	};

	const play = () => {
		const start = performance.now();
		const step = (now: number) => {
			const t = Math.min(1, (now - start) / BUILD_MS);
			shown = t;
			draw();
			if (t < 1) requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
	};

	const tick = () => {
		frame = 0;
		light.x += (light.tx - light.x) * 0.18;
		light.y += (light.ty - light.y) * 0.18;
		light.a += ((light.on ? 1 : 0) - light.a) * 0.12;
		draw();
		const moving = Math.abs(light.tx - light.x) > 0.5 || Math.abs(light.ty - light.y) > 0.5;
		const fading = Math.abs((light.on ? 1 : 0) - light.a) > 0.01;
		if (moving || fading) frame = requestAnimationFrame(tick);
	};

	const ready = Promise.all([
		img.complete && img.naturalWidth ? Promise.resolve() : new Promise((done) => img.addEventListener('load', done, { once: true })),
		document.fonts?.ready ?? Promise.resolve(),
	]);

	ready.then(() => {
		build();
		new ResizeObserver(() => build()).observe(canvas.parentElement!);
		addEventListener('resize', build, { passive: true });
		if (reduced) return;
		const io = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				io.disconnect();
				play();
			},
			{ threshold: 0.3 },
		);
		io.observe(canvas);

		if (!matchMedia('(hover: hover)').matches) return;
		canvas.addEventListener(
			'pointermove',
			(e) => {
				const r = canvas.getBoundingClientRect();
				light.tx = e.clientX - r.left;
				light.ty = e.clientY - r.top;
				if (!light.on) {
					light.x = light.tx;
					light.y = light.ty;
				}
				light.on = true;
				if (!frame) frame = requestAnimationFrame(tick);
			},
			{ passive: true },
		);
		canvas.addEventListener('pointerleave', () => {
			light.on = false;
			if (!frame) frame = requestAnimationFrame(tick);
		});
	});
}
