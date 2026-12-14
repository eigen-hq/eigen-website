/**
 * Baum hinter dem Hero, als Pixel-Art: Krone aus Laub-Wolken mit dunklen Bögen dazwischen, Licht von
 * oben links, Tupfen im Laub, gerader Stamm mit Wurzelfuß und Astloch. Abgedunkelt, damit Satz und
 * Manifest vorne bleiben.
 * - Die Pixel liegen im Raster der Seite (grid.ts, Zelle 64px): vier Baum-Pixel je Zelle, gleiche Linien.
 * - Der Stamm steht hinter der Bühne zwischen Code-Fenster und Liste, die Krone ragt oben heraus.
 * - Beim Laden wächst der Baum von unten herein; ab und zu flackert ein Blatt im Wind.
 * - Unter dem Cursor hellt er auf, wie das Raster.
 * - Dahinter das Titelbild der Website (wie im Footer, meadow.ts), gepixelt und dunkel, nur auf der
 *   Seite von Baum und Manifest: zum Text hin, nach oben und nach unten löst es sich in einzelne
 *   Pixel auf, damit Satz und Text frei stehen. Beim Laden kommen seine Pixel verstreut herein.
 * Reduzierte Bewegung: steht sofort, ohne Wind.
 */

const GRID = 64; // = CELL in grid.ts
const GROW = 1600; // ms, bis der Baum steht
const LAMP = 1.6; // zusätzliches Licht am Cursor (Faktor)
const DIM = 0.5; // ganzer Baum abgedunkelt, die Seite ist schwarz
/** Laub von hell nach dunkel: Glanz, Licht, Grün, Schatten, Unterkante. */
const LEAVES = [
	[205, 222, 98],
	[146, 196, 72],
	[92, 160, 62],
	[48, 110, 52],
	[30, 74, 38],
];
/** Holz: Licht, Mitte, Rand und Rinde, Astloch. */
const WOOD = [
	[214, 124, 52],
	[160, 92, 44],
	[100, 56, 28],
	[52, 26, 14],
];
const OUTLINE = [2, 4, 3]; // fast schwarz, aber deckend
const PHOTO = 0.2; // Titelbild hinter dem Baum, deutlich dunkler als der Baum
/** Schwellen für geordnetes Dithering (Bayer 4 × 4), wie im Footer. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
/** Wolken der Krone (x, y, Radius in Kronen-Radien), hinten oben zuerst, vorne unten zuletzt. */
const CLUMPS = [
	[0, -0.8, 0.36],
	[-0.42, -0.5, 0.36],
	[0.4, -0.52, 0.38],
	[-0.7, -0.08, 0.36],
	[0.02, -0.16, 0.44],
	[0.68, -0.06, 0.38],
	[-0.88, 0.32, 0.3],
	[-0.36, 0.3, 0.4],
	[0.32, 0.32, 0.4],
	[0.86, 0.34, 0.3],
];

function seeded(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
}

export function initHeroTree(canvas: HTMLCanvasElement) {
	const scene = canvas.parentElement;
	const ctx = canvas.getContext('2d');
	if (!scene || !ctx) return;
	const copy = scene.querySelector<HTMLElement>('.hero-copy');
	const stage = scene.querySelector<HTMLElement>('.hero-stage');
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const photo = new Image();
	photo.decoding = 'async';
	if (canvas.dataset.src) photo.src = canvas.dataset.src;

	const small = document.createElement('canvas');
	const s = small.getContext('2d');
	let cell = 16;
	let cols = 0;
	let rows = 0;
	let gx = 0; // Lage des ersten Pixels im Canvas (≤ 0), damit es aufs Seitenraster passt
	let gy = 0;
	let width = 0;
	let height = 0;
	let color: Float32Array | null = null; // r,g,b je Pixel; alles 0 = kein Baum
	let order: Float32Array | null = null; // 0 (Wurzel) … 1 (Kronenrand): wann der Pixel beim Wachsen kommt
	let leaf: Uint8Array | null = null;
	let out: ImageData | null = null;
	let fugen: CanvasPattern | null = null;
	let mx = -1e4;
	let my = -1e4;
	let frame = 0;
	let visible = true;
	let start = 0;
	const wind = new Map<number, number>();

	const build = () => {
		const box = scene.getBoundingClientRect();
		if (!box.width || !s) return;
		const dpr = Math.min(devicePixelRatio || 1, 2);
		width = box.width;
		height = box.height;
		cell = width < 720 ? 8 : 16; // ein Viertel bzw. Achtel der Rasterzelle
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

		// Seitenraster: senkrechte Linien bei (Fensterbreite/2) % 64 + k·64, waagrechte bei Seiten-y k·64.
		const lineX = (innerWidth / 2) % GRID;
		const mod = (a: number, b: number) => ((a % b) + b) % b;
		gx = mod(lineX - box.left, cell) - cell;
		gy = mod(-(box.top + scrollY), cell) - cell;
		cols = Math.ceil((width - gx) / cell);
		rows = Math.ceil((height - gy) / cell);
		small.width = cols;
		small.height = rows;

		// Stamm zwischen Code-Fenster und Liste (dort laufen nur die Leitungen), die Krone ragt über die
		// Bühne hinaus. Stehen Text und Bühne untereinander, rechts am Rand.
		const c = copy?.getBoundingClientRect();
		const st = stage?.getBoundingClientRect();
		const win = stage?.querySelector('.hero-window')?.getBoundingClientRect();
		const list = stage?.querySelector('.gets')?.getBoundingClientRect();
		const side = !!(c && st && st.left > c.right);
		const between = side && win && list && list.left > win.right;
		const rootPx = between ? (win.right + list.left) / 2 - box.left : width * 0.84;
		const rootX = Math.round((rootPx - gx) / cell);

		// Maße: fast so hoch wie der Hero, Krone gut zwei Drittel, Stamm darunter bis zum Boden.
		const groundY = rows - 1;
		const total = Math.round(rows * 0.9);
		const R = Math.max(6, Math.round(Math.min(total * 0.36, cols * (side ? 0.2 : 0.3))));
		const cy = groundY - total + 1.1 * R;
		const rand = seeded(11);

		// Krone aus Laub-Wolken, von hinten (oben) nach vorn (unten): jeder Pixel gehört der vordersten.
		const clumps = CLUMPS.map(([x, y, r]) => ({ x: rootX + 0.5 + x * R, y: cy + y * R, r: r * R }));
		const N = cols * rows;
		const owner = new Int16Array(N).fill(-1);
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				clumps.forEach((c, k) => {
					if ((x + 0.5 - c.x) ** 2 + (y + 0.5 - c.y) ** 2 <= c.r ** 2) owner[y * cols + x] = k;
				});
			}
		}
		const at = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? -1 : owner[y * cols + x]);

		// Stamm: gerade, unten mit Wurzelfuß; oben verschwindet er in der Krone.
		const tw = Math.max(4, Math.round(R * 0.5));
		const xL = rootX - Math.floor(tw / 2);
		const trunkTop = Math.round(cy + 0.3 * R);
		const bark = new Uint8Array(N);
		for (let y = trunkTop; y <= groundY; y++) {
			const flare = y === groundY ? 2 : y === groundY - 1 ? 1 : 0;
			for (let x = xL - flare; x < xL + tw + flare; x++) if (x >= 0 && x < cols) bark[y * cols + x] = 1;
		}

		color = new Float32Array(N * 3);
		order = new Float32Array(N);
		leaf = new Uint8Array(N);
		const set = (i: number, rgb: number[], f: number) => {
			color![i * 3] = rgb[0] * f;
			color![i * 3 + 1] = rgb[1] * f;
			color![i * 3 + 2] = rgb[2] * f;
		};
		const top = Math.max(0, Math.floor(cy - R * 1.2));
		const span = Math.max(1, groundY - top);
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				const i = y * cols + x;
				const k = owner[i];
				// Wann der Pixel beim Wachsen erscheint: erst der Stamm, dann die Krone von innen nach außen.
				order[i] = Math.min(1, ((groundY - y) / span) * 0.85 + (Math.abs(x - rootX) / Math.max(1, R)) * 0.15);
				// Ohne Platz hinter der Bühne steht er hinter dem Text: dann deutlich dunkler.
				const f = DIM * (between ? 1 : 0.5);
				if (k >= 0) {
					const c = clumps[k];
					const dx = (x + 0.5 - c.x) / c.r;
					const dy = (y + 0.5 - c.y) / c.r;
					// Bogen: oberer Rand einer Wolke, die vor einer anderen liegt.
					const behind = (j: number) => j >= 0 && j < k;
					if (dy < 0.15 && Math.abs(dx) < 0.9 && (behind(at(x, y - 1)) || (dx < -0.4 && behind(at(x - 1, y))) || (dx > 0.4 && behind(at(x + 1, y))))) {
						set(i, OUTLINE, 1);
						continue;
					}
					leaf[i] = 1;
					// Licht von oben links, dazu helle und dunkle Tupfen.
					const light = -(dx * 0.55 + dy * 0.85);
					let tone = light > 0.5 ? 0 : light > 0.1 ? 1 : light > -0.45 ? 2 : 3;
					const r = rand();
					if (r < 0.08) tone = Math.max(0, tone - 1);
					else if (r < 0.12) tone = Math.min(4, tone + 1);
					// Unterkante der Krone im Schatten.
					if (y > cy && (at(x, y + 1) < 0 || at(x, y + 2) < 0)) tone = 4;
					set(i, LEAVES[tone], f);
					continue;
				}
				if (bark[i]) {
					const u = (x - xL + 0.5) / tw;
					let rgb = u < 0.18 || u > 0.85 ? WOOD[2] : u < 0.45 ? WOOD[0] : WOOD[1];
					if (rand() < 0.14) rgb = WOOD[2];
					// Astloch in der Mitte des Stamms, Schatten direkt unter der Krone.
					const mid = Math.round((trunkTop + groundY) / 2 + 1);
					if (x === rootX && (y === mid || y === mid + 1)) rgb = WOOD[3];
					const shade = y < trunkTop + 3 && (at(x, y - 1) >= 0 || at(x, y - 2) >= 0) ? 0.55 : 1;
					set(i, rgb, f * shade);
					continue;
				}
				// Kontur außen: hält das Raster vom Baum fern, damit die Form klar bleibt.
				const near = (xx: number, yy: number) => at(xx, yy) >= 0 || (xx >= 0 && yy >= 0 && xx < cols && yy < rows && bark[yy * cols + xx]);
				if (near(x - 1, y) || near(x + 1, y) || near(x, y - 1) || near(x, y + 1)) set(i, OUTLINE, 1);
			}
		}
		// Titelbild in die leeren Pixel: wie object-fit cover, oben schmal und unten breit aufgelöst.
		if (photo.complete && photo.naturalWidth) {
			const read = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
			if (read) {
				read.canvas.width = cols;
				read.canvas.height = rows;
				const k = Math.max(cols / photo.naturalWidth, rows / photo.naturalHeight);
				const w = photo.naturalWidth * k;
				const h = photo.naturalHeight * k;
				read.drawImage(photo, (cols - w) / 2, (rows - h) / 2, w, h);
				const px = read.getImageData(0, 0, cols, rows).data;
				const topBand = Math.max(1, rows * 0.14);
				const bottomBand = Math.max(1, rows * 0.45);
				// Zum Text hin ausblenden: nebeneinander von der Textkante bis kurz hinter den Anfang der Bühne,
				// untereinander erst unterhalb des Texts. Werte in Pixeln des Bilds.
				const ramp = (v: number, a: number, b: number) => Math.min(1, Math.max(0, (v - a) / Math.max(1, b - a)));
				const textX = c ? (c.right - box.left - gx) / cell : 0;
				const fullX = st ? Math.max(textX + 12, (st.left - box.left - gx) / cell + 10) : textX + 12;
				const textY = c ? (c.bottom - box.top - gy) / cell : 0;
				for (let y = 0; y < rows; y++) {
					const keepY = Math.min(1, (y + 0.5) / topBand, (rows - y - 0.5) / bottomBand);
					for (let x = 0; x < cols; x++) {
						const keep = keepY * (side ? ramp(x + 0.5, textX, fullX) : ramp(y + 0.5, textY, textY + 12));
						const i = y * cols + x;
						if (color[i * 3] || color[i * 3 + 1] || color[i * 3 + 2]) continue;
						if (BAYER[(y % 4) * 4 + (x % 4)] >= keep) continue;
						const f = PHOTO * (0.6 + 0.4 * keep);
						set(i, [px[i * 4] + 1, px[i * 4 + 1] + 1, px[i * 4 + 2] + 1], f);
						order[i] = rand();
					}
				}
			}
		}
		out = s.createImageData(cols, rows);

		// Fugen: 1px rechts und unten in jedem Pixel ausgestanzt, das Raster dahinter scheint durch.
		const tile = document.createElement('canvas');
		tile.width = tile.height = cell;
		const tc = tile.getContext('2d');
		if (tc) {
			tc.fillRect(cell - 1, 0, 1, cell);
			tc.fillRect(0, cell - 1, cell, 1);
			fugen = ctx.createPattern(tile, 'repeat');
		}
		kick();
	};

	const draw = (now: number) => {
		frame = 0;
		if (!color || !order || !out || !s) return;
		if (!start) start = now;
		const p = still ? 1 : Math.min(1, (now - start) / GROW);
		const grown = 1 - (1 - p) ** 3;
		const o = out.data;
		const cx = (mx - gx) / cell;
		const cy = (my - gy) / cell;
		const reach = Math.round(220 / cell);
		for (let i = 0; i < cols * rows; i++) {
			const r = color[i * 3];
			const g = color[i * 3 + 1];
			const b = color[i * 3 + 2];
			if ((!r && !g && !b) || order[i] > grown) {
				o[i * 4 + 3] = 0;
				continue;
			}
			const x = i % cols;
			const y = (i - x) / cols;
			const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
			const f = 1 + (d < reach ? (1 - d / reach) ** 2 * LAMP : 0) + (wind.get(i) ?? 0);
			o[i * 4] = r * f;
			o[i * 4 + 1] = g * f;
			o[i * 4 + 2] = b * f;
			o[i * 4 + 3] = 255;
		}
		s.putImageData(out, 0, 0);
		ctx.clearRect(0, 0, width, height);
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(small, gx, gy, cols * cell, rows * cell);
		if (fugen) {
			ctx.save();
			ctx.globalCompositeOperation = 'destination-out';
			ctx.translate(gx, gy);
			ctx.fillStyle = fugen;
			ctx.fillRect(0, 0, width - gx, height - gy);
			ctx.restore();
		}
		for (const [i, v] of wind) {
			if (v < 0.01) wind.delete(i);
			else wind.set(i, v * 0.92);
		}
		if (visible && !still && (p < 1 || wind.size)) kick();
	};

	function kick() {
		if (!frame) frame = requestAnimationFrame(draw);
	}

	new IntersectionObserver(([e]) => {
		visible = e.isIntersecting;
		if (visible) kick();
	}).observe(scene);

	if (!still) {
		setInterval(() => {
			if (!visible || !leaf || document.hidden) return;
			for (let tries = 0; tries < 60; tries++) {
				const i = Math.floor(Math.random() * leaf.length);
				if (!leaf[i]) continue;
				for (const o of [0, 1, -1, cols, -cols]) if (leaf[i + o]) wind.set(i + o, 0.7);
				kick();
				return;
			}
		}, 220);
	}

	scene.addEventListener('pointermove', (e) => {
		if (e.pointerType !== 'mouse') return;
		const box = scene.getBoundingClientRect();
		mx = e.clientX - box.left;
		my = e.clientY - box.top;
		kick();
	});
	scene.addEventListener('pointerleave', () => {
		mx = my = -1e4;
		kick();
	});

	new ResizeObserver(() => build()).observe(scene);
	photo.addEventListener('load', build);
}
