/**
 * Titelbild der Website (Hügelwiese) hinter dem Hero, in eckige Pixel zerlegt: dieselbe Landschaft
 * wie auf eigen-platform.com, nur technisch. Beim Laden löst sich das Bild von groben zu feinen
 * Pixeln auf, jede Stufe blendet weich über die vorige. Unter dem Cursor hellen die Pixel leicht auf,
 * das Licht folgt mit etwas Verzögerung und blendet weich ein und aus. Reduzierte Bewegung: gleich das fertige Bild, ohne Licht.
 */
const CELL = 10; // Pixelgröße am Ende, in CSS-Pixeln
const STEPS = [80, 40, 20, CELL];
const STEP_MS = 220;
const LIGHT = 140; // Radius des Lichts, in CSS-Pixeln

export function initPixels(canvas: HTMLCanvasElement) {
	const src = canvas.dataset.src;
	const ctx = canvas.getContext('2d');
	if (!src || !ctx) return;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const img = new Image();
	img.decoding = 'async';
	img.src = src;

	let w = 0;
	let h = 0;
	let dpr = 1;
	let cell = CELL;
	let base: HTMLCanvasElement | null = null; // fertiges Bild in Endauflösung
	const light = { x: 0, y: 0, tx: 0, ty: 0, a: 0, on: false };
	let frame = 0;

	/** Bild auf ein kleines Raster rechnen (Fläche füllen wie object-fit: cover). */
	const shrink = (size: number) => {
		const cols = Math.max(1, Math.ceil(w / size));
		const rows = Math.max(1, Math.ceil(h / size));
		const small = document.createElement('canvas');
		small.width = cols;
		small.height = rows;
		const s = small.getContext('2d')!;
		const scale = Math.max(cols / img.naturalWidth, rows / img.naturalHeight);
		const dw = img.naturalWidth * scale;
		const dh = img.naturalHeight * scale;
		s.drawImage(img, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
		return small;
	};

	const paint = (small: HTMLCanvasElement, size: number, alpha = 1) => {
		ctx.imageSmoothingEnabled = false;
		ctx.globalAlpha = alpha;
		ctx.drawImage(small, 0, 0, small.width * size * dpr, small.height * size * dpr);
		ctx.globalAlpha = 1;
	};

	const draw = () => {
		if (!base) return;
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		paint(base, cell);
		if (light.a < 0.01) return;
		// Licht: Zellen im Umkreis heller, nach außen weniger. Gezählt in ganzen Zellen.
		const cx = light.x / cell;
		const cy = light.y / cell;
		const r = LIGHT / cell;
		ctx.fillStyle = '#fff';
		for (let y = Math.floor(cy - r); y <= cy + r; y++) {
			for (let x = Math.floor(cx - r); x <= cx + r; x++) {
				const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / r;
				if (d >= 1) continue;
				ctx.globalAlpha = (1 - d) * (1 - d) * 0.18 * light.a;
				ctx.fillRect(x * cell * dpr, y * cell * dpr, cell * dpr, cell * dpr);
			}
		}
		ctx.globalAlpha = 1;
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

	const resize = () => {
		const r = canvas.getBoundingClientRect();
		dpr = Math.min(devicePixelRatio || 1, 2);
		w = r.width;
		h = r.height;
		canvas.width = Math.round(w * dpr);
		canvas.height = Math.round(h * dpr);
		// Schmale Fenster: etwas kleinere Pixel, sonst wirkt das Bild zu grob.
		cell = w < 600 ? 8 : CELL;
		if (img.complete && img.naturalWidth) {
			base = shrink(cell);
			draw();
		}
	};

	const intro = () => {
		resize();
		if (reduced) {
			canvas.dataset.ready = '';
			return;
		}
		const steps = STEPS.map((s) => (s === CELL ? cell : s));
		let i = 0;
		let prev: HTMLCanvasElement | null = null;
		const next = () => {
			const size = steps[i];
			const small = size === cell ? base! : shrink(size);
			const start = performance.now();
			const fade = (now: number) => {
				const t = Math.min(1, (now - start) / STEP_MS);
				ctx.clearRect(0, 0, canvas.width, canvas.height);
				if (prev) paint(prev, steps[i - 1]);
				paint(small, size, t);
				if (t < 1) return requestAnimationFrame(fade);
				prev = small;
				i += 1;
				if (i < steps.length) next();
				else draw();
			};
			requestAnimationFrame(fade);
		};
		canvas.dataset.ready = '';
		next();
	};

	if (img.complete && img.naturalWidth) intro();
	else img.addEventListener('load', intro, { once: true });

	new ResizeObserver(() => {
		if (base) resize();
	}).observe(canvas);

	if (reduced || !matchMedia('(hover: hover)').matches) return;
	const host = canvas.parentElement ?? canvas;
	host.addEventListener(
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
	host.addEventListener('pointerleave', () => {
		light.on = false;
		if (!frame) frame = requestAnimationFrame(tick);
	});
}
