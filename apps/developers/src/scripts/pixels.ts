/**
 * Titelbild der Website (Hügelwiese) hinter dem Hero, in eckige Pixel zerlegt: dieselbe Landschaft
 * wie auf eigen-platform.com, nur technisch. Beim Laden steht erst das Foto scharf da wie auf der
 * Website, von der man meist kommt; dann zerfällt es Stufe um Stufe in immer gröbere Pixel, jede
 * Stufe blendet weich über die vorige. Unter dem Cursor hellen die Pixel leicht auf,
 * das Licht folgt mit etwas Verzögerung und blendet weich ein und aus. Reduzierte Bewegung: gleich das fertige Bild, ohne Licht.
 */
const CELL = 20; // Pixelgröße am Ende, in CSS-Pixeln (schmale Fenster: CELL_NARROW)
const CELL_NARROW = 14;
const HOLD_MS = 450; // so lange steht das scharfe Foto, bevor es zerfällt
const STEP_MS = 300;
const PHOTO_WAIT_MS = 1200; // kommt das große Foto später, beginnt das Bild gleich mit Pixeln
const LIGHT = 140; // Radius des Lichts, in CSS-Pixeln

export function initPixels(canvas: HTMLCanvasElement) {
	const src = canvas.dataset.src;
	const ctx = canvas.getContext('2d');
	if (!src || !ctx) return;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	// Kleines Bild für die Pixel (rechnet sauber herunter), großes nur für den scharfen Anfang.
	const img = new Image();
	img.decoding = 'async';
	img.src = src;
	const photo = new Image();
	if (!reduced && canvas.dataset.photo) {
		photo.decoding = 'async';
		photo.src = canvas.dataset.photo;
	}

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
		cell = w < 600 ? CELL_NARROW : CELL;
		if (img.complete && img.naturalWidth) {
			base = shrink(cell);
			draw();
		}
	};

	/** Das große Foto scharf, Fläche füllend wie object-fit: cover. */
	const paintPhoto = () => {
		const scale = Math.max(canvas.width / photo.naturalWidth, canvas.height / photo.naturalHeight);
		const dw = photo.naturalWidth * scale;
		const dh = photo.naturalHeight * scale;
		ctx.imageSmoothingEnabled = true;
		ctx.drawImage(photo, (canvas.width - dw) / 2, (canvas.height - dh) / 2, dw, dh);
	};

	const intro = (withPhoto: boolean) => {
		resize();
		canvas.dataset.ready = '';
		if (reduced) return;
		// Vom Foto aus immer gröber: ein Viertel, die Hälfte, dann die Endgröße.
		const steps = [cell / 4, cell / 2, cell];
		let i = 0;
		let prev: (() => void) | null = withPhoto ? paintPhoto : null;
		const next = () => {
			const size = steps[i];
			const small = size === cell ? base! : shrink(size);
			const start = performance.now();
			const fade = (now: number) => {
				const t = Math.min(1, (now - start) / STEP_MS);
				ctx.clearRect(0, 0, canvas.width, canvas.height);
				prev?.();
				paint(small, size, t);
				if (t < 1) return requestAnimationFrame(fade);
				prev = () => paint(small, size);
				i += 1;
				if (i < steps.length) next();
				else draw();
			};
			requestAnimationFrame(fade);
		};
		if (withPhoto) {
			paintPhoto();
			setTimeout(next, HOLD_MS);
		} else next();
	};

	// Start, sobald das kleine Bild da ist und das Foto auch (oder die Wartezeit um ist).
	const loaded = (el: HTMLImageElement) =>
		el.complete && el.naturalWidth
			? Promise.resolve(true)
			: new Promise<boolean>((done) => {
					el.addEventListener('load', () => done(true), { once: true });
					el.addEventListener('error', () => done(false), { once: true });
				});
	const timeout = new Promise<boolean>((done) => setTimeout(() => done(false), PHOTO_WAIT_MS));
	loaded(img).then(async (ok) => {
		if (!ok) return;
		const withPhoto = !reduced && !!canvas.dataset.photo && (await Promise.race([loaded(photo), timeout]));
		intro(withPhoto);
	});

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
