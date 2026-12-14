/**
 * Footer-Bild, liegt hinter dem ganzen Footer (Logo, Links, Baumdiagramm):
 * - das Titelbild der Website (Hügelwiese), in eckige Pixel zerlegt und abgedunkelt, oben dunkler,
 *   damit Logo und Links lesbar bleiben;
 * - ein Pixel-Baum, dessen Stamm und Äste genau unter den Ästen des Baumdiagramms liegen (gleiche
 *   Knoten, aus data-tree-nodes); die Krone wächst um Äste und Blätter;
 * - ein Stamm wie beim Baum im Hero (heroTree.ts): breit, Licht links, Rinde, Astloch.
 * Unter dem Cursor hellt das Bild auf. In der Krone flackert ab und zu ein Blatt im Wind.
 * Oben löst sich das Bild in einzelne Pixel auf (geordnetes Dithering), so läuft die Seite darüber
 * ohne Kante in den Footer über. Die Wortmarke „Eigen“ ist Glas: dieselbe Szene, weich und heller,
 * nur in den Buchstaben (CSS background-clip: text, Bild von hier).
 *
 * Ablauf: Bild und Baum entstehen einmal in einer kleinen Fläche (ein Bildpunkt = ein Pixel). Je Bild
 * kommt das Licht dazu, dann wird sie ohne Glättung hochskaliert und mit Fugen geteilt.
 */

type TreeNode = { id: string; x: number; y: number; parent?: string; leaf?: boolean };

const VIEW = { w: 1200, h: 400 }; // Koordinaten des Diagramms (Footer.astro)
const BASE = 0.34; // Grundhelligkeit
const LAMP = 0.6; // zusätzliches Licht am Cursor
const PHOTO = 0.6; // Bild dunkler als der Baum, damit der Baum davor steht
/** Holz wie im Hero (heller angesetzt, BASE dunkelt ab): Licht, Mitte, Rand und Rinde, Astloch. */
const WOOD = [
	[255, 150, 64],
	[200, 115, 55],
	[125, 70, 35],
	[65, 32, 18],
];

/** Schwellen für geordnetes Dithering (Bayer 4 × 4): je kleiner, desto früher steht der Pixel. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const FADE = 220; // px: so hoch ist das Band oben, in dem sich das Bild auflöst
const GLASS = 1.25; // Helligkeit der Szene in den Buchstaben

/** Zufall mit festem Startwert: der Baum sieht bei jedem Laden gleich aus. */
function seeded(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) % 4294967296;
		return seed / 4294967296;
	};
}

export function initMeadow(scene: HTMLElement) {
	const canvas = scene.querySelector<HTMLCanvasElement>('[data-meadow]');
	const diagram = scene.querySelector<HTMLElement>('[data-tree]');
	const mark = scene.querySelector<HTMLElement>('.wordmark');
	let glassUrl = '';
	const src = canvas?.dataset.src;
	const ctx = canvas?.getContext('2d');
	if (!canvas || !diagram || !src || !ctx) return;
	const nodes: TreeNode[] = JSON.parse(diagram.dataset.treeNodes ?? '[]');
	const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
	const depthOf = (n: TreeNode): number => (n.parent ? depthOf(byId[n.parent]) + 1 : 0);
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

	const photo = new Image();
	photo.decoding = 'async';
	photo.src = src;

	const small = document.createElement('canvas'); // fertiges Bild in Pixeln, je Bild neu
	const s = small.getContext('2d');
	let cell = 12;
	let cols = 0;
	let rows = 0;
	let width = 0;
	let height = 0;
	let reach = 16;
	let base: Float32Array | null = null; // Farbe je Pixel, schon mit Verlauf
	let crown: Uint8Array | null = null; // 1 = Teil der Krone (für Wind)
	let gone: Uint8Array | null = null; // 1 = Pixel im Übergang oben weggelassen
	let out: ImageData | null = null;
	let fugen: CanvasPattern | null = null;
	let mx = -1e4;
	let my = -1e4;
	let frame = 0;
	let visible = false;
	const wind = new Map<number, number>(); // Pixel → Aufhellung, klingt ab

	const build = () => {
		const box = scene.getBoundingClientRect();
		if (!box.width || !photo.complete || !photo.naturalWidth || !s) return;
		const dpr = Math.min(devicePixelRatio || 1, 2);
		width = box.width;
		height = box.height;
		cell = width < 720 ? 8 : 12; // = --space-2 bzw. --space-3
		reach = Math.round(190 / cell);
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		cols = Math.ceil(width / cell);
		rows = Math.ceil(height / cell);
		small.width = cols;
		small.height = rows;

		// Bild wie object-fit: cover, unten bündig (Wiese am Boden, Himmel hinter den Links).
		const read = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
		if (!read) return;
		read.canvas.width = cols;
		read.canvas.height = rows;
		const scale = Math.max(cols / photo.naturalWidth, rows / photo.naturalHeight);
		const w = photo.naturalWidth * scale;
		const h = photo.naturalHeight * scale;
		read.drawImage(photo, (cols - w) / 2, rows - h, w, h);
		const px = read.getImageData(0, 0, cols, rows).data;
		for (let i = 0; i < px.length; i += 4) {
			px[i] *= PHOTO;
			px[i + 1] *= PHOTO;
			px[i + 2] *= PHOTO;
		}

		// Diagramm-Koordinaten → Pixel in der Szene.
		const d = diagram.getBoundingClientRect();
		const toX = (x: number) => (d.left - box.left + (x / VIEW.w) * d.width) / cell;
		const toY = (y: number) => (d.top - box.top + (y / VIEW.h) * d.height) / cell;
		const ux = d.width / VIEW.w / cell;
		const uy = d.height / VIEW.h / cell;
		const rand = seeded(7);

		// Krone als Maske: Kuppel über der Mitte, Füllung zwischen Ästen und Blättern, Haufen um jeden Knoten.
		const m = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
		if (!m) return;
		m.canvas.width = cols;
		m.canvas.height = rows;
		m.fillStyle = '#fff';
		m.beginPath();
		m.ellipse(toX(600), toY(150), 470 * ux, 165 * uy, 0, 0, Math.PI * 2);
		m.fill();
		for (const n of nodes) {
			if (depthOf(n) !== 3) continue;
			const p = byId[n.parent!];
			m.beginPath();
			m.ellipse(toX((n.x + p.x) / 2), toY((n.y + p.y) / 2), (Math.abs(n.x - p.x) / 2 + 40) * ux, ((p.y - n.y) / 2 + 20) * uy, 0, 0, Math.PI * 2);
			m.fill();
		}
		for (const n of nodes) {
			if (depthOf(n) < 2) continue;
			const r = n.leaf ? 62 : 85;
			for (let i = 0; i < (n.leaf ? 6 : 8); i++) {
				const a = rand() * Math.PI * 2;
				const dist = rand() * r * 0.8;
				m.beginPath();
				m.ellipse(toX(n.x) + Math.cos(a) * dist * ux, toY(n.y) + Math.sin(a) * dist * 0.6 * uy, r * (0.5 + rand() * 0.4) * ux, r * (0.4 + rand() * 0.3) * uy, 0, 0, Math.PI * 2);
				m.fill();
			}
		}
		const mask = m.getImageData(0, 0, cols, rows).data;
		const top = toY(0);
		const bottom = toY(230);
		crown = new Uint8Array(cols * rows);
		const inside = (i: number) => i >= 0 && i < cols * rows && mask[i * 4] >= 128;
		for (let i = 0; i < cols * rows; i++) {
			if (!inside(i)) continue;
			crown[i] = 1;
			// Rand der Krone dunkel, wie eine Kontur in Pixel-Art.
			if (!inside(i - 1) || !inside(i + 1) || !inside(i - cols) || !inside(i + cols)) {
				px[i * 4] = 14;
				px[i * 4 + 1] = 34;
				px[i * 4 + 2] = 16;
				continue;
			}
			// Licht von oben, dazu Rauschen; einzelne Blätter fangen mehr Licht.
			const t = Math.min(1, Math.max(0, (Math.floor(i / cols) - top) / (bottom - top)));
			const light = (1.15 - t * 0.65) * (0.8 + rand() * 0.4) * (rand() < 0.06 ? 1.5 : 1);
			px[i * 4] = 78 * light;
			px[i * 4 + 1] = 168 * light;
			px[i * 4 + 2] = 64 * light;
		}

		// Äste entlang der Diagramm-Äste, Holz in der Mitte des Stamm-Farbtons, unten dunkler.
		const paint = (i: number, rgb: number[], shade = 1) => {
			px[i * 4] = rgb[0] * shade;
			px[i * 4 + 1] = rgb[1] * shade;
			px[i * 4 + 2] = rgb[2] * shade;
			if (crown) crown[i] = 0;
		};
		const wood = (x0: number, y0: number, x1: number, y1: number, thick: number) => {
			const xa = Math.max(0, Math.round(Math.min(x0, x1) - thick / 2));
			const xb = Math.min(cols, Math.round(Math.max(x0, x1) + thick / 2));
			const ya = Math.max(0, Math.round(Math.min(y0, y1) - thick / 2));
			const yb = Math.min(rows, Math.round(Math.max(y0, y1) + thick / 2));
			for (let y = ya; y < yb; y++) {
				for (let x = xa; x < xb; x++) {
					const edge = y === yb - 1 || x === xb - 1;
					paint(y * cols + x, WOOD[edge ? 2 : rand() < 0.15 ? 2 : 1], 0.85 + rand() * 0.2);
				}
			}
		};
		// Stamm: gerade vom Boden bis zum Querast, breit, Licht von links, Rinde und Astloch.
		const tw = Math.max(3, Math.round((d.width * 0.075) / cell)); // mit der Breite des Diagramms
		const root = nodes.find((n) => !n.parent)!;
		const stamm = nodes.find((n) => n.parent === root.id)!;
		const tx = Math.round(toX(root.x) - tw / 2);
		const tTop = Math.round(toY(stamm.y) - 1);
		const knot = Math.round((tTop + rows) / 2);
		for (let y = tTop; y < rows; y++) {
			for (let x = tx; x < tx + tw; x++) {
				if (x < 0 || x >= cols) continue;
				const u = (x - tx + 0.5) / tw;
				let rgb = u < 0.16 || u > 0.84 ? WOOD[2] : u < 0.42 ? WOOD[0] : WOOD[1];
				if (rand() < 0.14) rgb = WOOD[2];
				if (Math.abs(x - (tx + tw / 2)) < 1 && (y === knot || y === knot + 1)) rgb = WOOD[3];
				// Direkt unter dem Querast im Schatten.
				paint(y * cols + x, rgb, y < tTop + 2 ? 0.6 : 1);
			}
		}
		for (const n of nodes) {
			if (!n.parent || n.id === stamm.id) continue;
			const p = byId[n.parent];
			const thick = Math.max(1, Math.round(tw * (depthOf(n) === 2 ? 0.4 : 0.22)));
			wood(toX(p.x), toY(p.y), toX(n.x), toY(p.y), thick);
			wood(toX(n.x), toY(p.y), toX(n.x), toY(n.y), thick);
		}

		// Verlauf: oben (Logo und Links) dunkel, ab dem Baum volle Helligkeit.
		base = new Float32Array(cols * rows * 3);
		for (let y = 0; y < rows; y++) {
			const t = Math.min(1, Math.max(0, y / Math.max(1, top)));
			const fade = 0.25 + 0.75 * t * t;
			for (let x = 0; x < cols; x++) {
				const i = y * cols + x;
				base[i * 3] = px[i * 4] * fade;
				base[i * 3 + 1] = px[i * 4 + 1] * fade;
				base[i * 3 + 2] = px[i * 4 + 2] * fade;
			}
		}
		out = s.createImageData(cols, rows);

		// Übergang: im Band oben bleibt je Zeile ein wachsender Anteil Pixel stehen, im Bayer-Muster.
		const band = Math.max(1, Math.round(FADE / cell));
		gone = new Uint8Array(cols * rows);
		for (let y = 0; y < Math.min(band, rows); y++) {
			const keep = ((y + 0.5) / band) ** 1.3;
			for (let x = 0; x < cols; x++) if (BAYER[(y % 4) * 4 + (x % 4)] >= keep) gone[y * cols + x] = 1;
		}
		glass(box);

		// Fugen: 1px dunkle Linie rechts und unten in jedem Pixel, halb deckend.
		const tile = document.createElement('canvas');
		tile.width = tile.height = cell;
		const tc = tile.getContext('2d');
		if (tc) {
			tc.fillStyle = 'rgba(0,0,0,0.55)';
			tc.fillRect(cell - 1, 0, 1, cell);
			tc.fillRect(0, cell - 1, cell, 1);
			fugen = ctx.createPattern(tile, 'repeat');
		}
		draw();
	};

	const draw = () => {
		frame = 0;
		if (!base || !out || !s) return;
		const o = out.data;
		const cx = mx / cell;
		const cy = my / cell;
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				const i = y * cols + x;
				const dist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
				const lamp = dist < reach ? (1 - dist / reach) ** 2 : 0;
				const f = BASE + lamp * LAMP + (wind.get(i) ?? 0);
				const r = base[i * 3] * f;
				const gr = base[i * 3 + 1] * f;
				const b = base[i * 3 + 2] * f;
				o[i * 4] = r;
				o[i * 4 + 1] = gr;
				o[i * 4 + 2] = b;
				o[i * 4 + 3] = gone?.[i] ? 0 : 255;
			}
		}
		s.putImageData(out, 0, 0);
		ctx.clearRect(0, 0, width, height);
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(small, 0, 0, cols * cell, rows * cell);
		if (fugen) {
			ctx.fillStyle = fugen;
			ctx.fillRect(0, 0, width, height);
		}
		for (const [i, v] of wind) {
			if (v < 0.01) wind.delete(i);
			else wind.set(i, v * 0.92);
		}
		// Läuft weiter, solange der Footer zu sehen ist und Blätter im Wind nachleuchten.
		if (visible && !still && wind.size) kick();
	};

	/** Glas: die Szene ohne Verlauf nach oben, heller, auf ein Sechstel verkleinert und weich wieder
	 *  vergrößert (wirkt wie Unschärfe hinter Milchglas). Liegt als Bild in den Buchstaben. */
	function glass(box: DOMRect) {
		if (!mark || !base) return;
		const g = document.createElement('canvas');
		const gc = g.getContext('2d');
		const tiny = document.createElement('canvas');
		const tc = tiny.getContext('2d');
		if (!gc || !tc) return;
		g.width = cols;
		g.height = rows;
		const img = gc.createImageData(cols, rows);
		const top = (diagram?.getBoundingClientRect().top ?? box.top) - box.top;
		const fadeRows = Math.max(1, top / cell);
		for (let y = 0; y < rows; y++) {
			const t = Math.min(1, Math.max(0, y / fadeRows));
			const undo = 1 / (0.25 + 0.75 * t * t); // Verlauf aus base wieder herausrechnen
			for (let x = 0; x < cols; x++) {
				const i = y * cols + x;
				img.data[i * 4] = base[i * 3] * undo * BASE * GLASS;
				img.data[i * 4 + 1] = base[i * 3 + 1] * undo * BASE * GLASS;
				img.data[i * 4 + 2] = base[i * 3 + 2] * undo * BASE * GLASS;
				img.data[i * 4 + 3] = 255;
			}
		}
		gc.putImageData(img, 0, 0);
		tiny.width = Math.max(2, Math.round(cols / 6));
		tiny.height = Math.max(2, Math.round(rows / 6));
		tc.imageSmoothingEnabled = true;
		tc.imageSmoothingQuality = 'high';
		tc.drawImage(g, 0, 0, tiny.width, tiny.height);
		const m = mark.getBoundingClientRect();
		mark.style.setProperty('--glass-w', `${width}px`);
		mark.style.setProperty('--glass-h', `${height}px`);
		mark.style.setProperty('--glass-x', `${box.left - m.left}px`);
		mark.style.setProperty('--glass-y', `${box.top - m.top}px`);
		tiny.toBlob((blob) => {
			if (!blob) return;
			if (glassUrl) URL.revokeObjectURL(glassUrl);
			glassUrl = URL.createObjectURL(blob);
			mark.style.setProperty('--glass', `url("${glassUrl}")`);
			mark.classList.add('is-glass');
		});
	}

	function kick() {
		if (!frame) frame = requestAnimationFrame(draw);
	}

	new IntersectionObserver(([e]) => {
		visible = e.isIntersecting;
		if (visible) kick();
	}).observe(scene);

	// Wind: ab und zu hellt eine kleine Gruppe Blätter kurz auf.
	if (!still) {
		setInterval(() => {
			if (!visible || !crown || document.hidden) return;
			for (let tries = 0; tries < 60; tries++) {
				const i = Math.floor(Math.random() * crown.length);
				if (!crown[i]) continue;
				for (const o of [0, 1, -1, cols, -cols]) if (crown[i + o]) wind.set(i + o, 0.5);
				kick();
				return;
			}
		}, 180);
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
	document.fonts?.ready.then(build);
}
