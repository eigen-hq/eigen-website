/**
 * Titelbild der Website (Hügelwiese) hinter dem Hero, in eckige Pixel zerlegt: dieselbe Landschaft
 * wie auf eigen-platform.com, nur technisch. Beim Laden steht erst das Foto als normales Bild da,
 * genau wie auf der Website, von der man meist kommt (img[data-photo] in index.astro). Dann zerfällt
 * es auf diesem Canvas stufenlos in immer gröbere Pixel, das Abdunkeln läuft im selben Takt mit. Unter dem Cursor hellen die Pixel leicht auf, das Licht folgt mit etwas Verzögerung.
 * Reduzierte Bewegung: gleich das fertige Pixelbild, ohne Licht.
 */
const CELL = 20; // Pixelgröße am Ende, in CSS-Pixeln (schmale Fenster: CELL_NARROW)
const CELL_NARROW = 14;
const HOLD_MS = 900; // so lange steht das Foto, bevor es zerfällt
const MORPH_MS = 1800; // Dauer vom Foto zum fertigen Pixelbild
const START_CELL = 2; // kleinste Zelle am Anfang, in CSS-Pixeln
const FADE_IN = 0.12; // Anteil der Dauer, in dem das Raster übers Foto einblendet
const PHOTO_WAIT_MS = 2500; // kommt das Foto nicht, beginnen die Pixel trotzdem
const ZOOM = 1.1; // Ausschnitt wie das Foto: 110 %, mittig (HeroBackground.astro der Website)
const LIGHT = 140; // Radius des Lichts, in CSS-Pixeln

export function initPixels(canvas: HTMLCanvasElement) {
	const src = canvas.dataset.src;
	const ctx = canvas.getContext('2d');
	if (!src || !ctx) return;
	const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
	// Kleines Bild für die Pixel (rechnet sauber herunter); das Foto steht als <img> darunter.
	const img = new Image();
	img.decoding = 'async';
	img.src = src;
	const photo = canvas.parentElement?.querySelector<HTMLImageElement>('img[data-photo]');

	let w = 0;
	let h = 0;
	let dpr = 1;
	let cell = CELL;
	let base: HTMLCanvasElement | null = null; // fertiges Bild in Endauflösung
	const light = { x: 0, y: 0, tx: 0, ty: 0, a: 0, on: false };
	let frame = 0;
	let playing = false; // Intro läuft: nichts dazwischen malen, sonst verschwindet das Foto

	/** Bild auf ein kleines Raster rechnen (Fläche füllen wie object-fit: cover). */
	const shrink = (size: number, from: HTMLImageElement = img) => {
		const cols = Math.max(1, Math.ceil(w / size));
		const rows = Math.max(1, Math.ceil(h / size));
		const small = document.createElement('canvas');
		small.width = cols;
		small.height = rows;
		const s = small.getContext('2d')!;
		const scale = Math.max(cols / from.naturalWidth, rows / from.naturalHeight) * ZOOM;
		const dw = from.naturalWidth * scale;
		const dh = from.naturalHeight * scale;
		s.imageSmoothingQuality = 'high';
		s.drawImage(from, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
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
		if (playing) return;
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
			if (!playing) draw();
		}
	};

	/** Abdunkeln über dem Bild (index.astro, .hero::before), 0 … 1: läuft mit dem Zerfall mit. */
	const veil = (v: number) => canvas.parentElement?.style.setProperty('--veil', v.toFixed(3));

	const intro = (withPhoto: boolean) => {
		resize();
		if (reduced || !withPhoto) {
			// Ohne Bewegung oder ohne Foto: gleich das fertige Pixelbild.
			veil(1);
			canvas.dataset.ready = '';
			if (!reduced) {
				canvas.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: 'ease' });
			}
			return;
		}
		// Stufenlos vom Foto zum Pixelbild: die Zellen wachsen Pixel für Pixel von START_CELL bis zur
		// Endgröße, gleichmäßig fürs Auge (geometrisch), weich an- und auslaufend. Am Anfang blendet
		// das Raster über das Foto darunter ein; das Abdunkeln läuft im selben Takt mit.
		playing = true;
		ctx.clearRect(0, 0, canvas.width, canvas.height);
		const fine = new Map<number, HTMLCanvasElement>();
		let begin = 0;
		const morph = (now: number) => {
			if (!begin) begin = now;
			const t = Math.min(1, (now - begin) / MORPH_MS);
			const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
			const size = t < 1 ? Math.max(START_CELL, Math.round(START_CELL * Math.pow(cell / START_CELL, e))) : cell;
			let small = size === cell ? base! : fine.get(size);
			if (!small) {
				// Feine Stufen aus dem großen Foto, sonst wirken sie verwaschen.
				small = shrink(size, size < 8 && photo?.naturalWidth ? photo : img);
				fine.set(size, small);
			}
			ctx.clearRect(0, 0, canvas.width, canvas.height);
			paint(small, size, Math.min(1, t / FADE_IN));
			veil(e);
			if (t < 1) return requestAnimationFrame(morph);
			playing = false;
			draw();
		};
		setTimeout(() => {
			canvas.dataset.ready = '';
			requestAnimationFrame(morph);
		}, HOLD_MS);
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
		const withPhoto = !reduced && !!photo && (await Promise.race([loaded(photo), timeout]));
		// Erst zerfallen, wenn das Foto wirklich gemalt ist, sonst sieht man es nicht.
		if (withPhoto) await photo!.decode().catch(() => {});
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
