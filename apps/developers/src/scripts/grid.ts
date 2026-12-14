/**
 * Raster hinter der ganzen Seite (Canvas, fest im Fenster, Linien wandern mit dem Scrollen):
 * – Zellen um den Cursor hellen auf, Linien dort werden deutlicher (Taschenlampe übers Papier).
 * – Einzelne Zellen glimmen ruhig auf und verlöschen, selten in einer Akzentfarbe.
 * – Spur: wo der Cursor war, klingt die Zelle langsam aus.
 * Reduzierte Bewegung: nur das stille Raster. Läuft nur, solange etwas passiert.
 */

const CELL = 64; // = --space-16
const LINE = 'rgba(255,255,255,0.06)';
/** Akzentfarben für dunklen Grund aus tokens.css (--color-accent-*-on-dark) als „r,g,b“. */
const accents = () =>
	['green', 'blue', 'yellow', 'red'].map((c) => {
		const hex = getComputedStyle(document.documentElement).getPropertyValue(`--color-accent-${c}-on-dark`).trim();
		const n = parseInt(hex.slice(1), 16);
		return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
	});

type Glow = { x: number; y: number; a: number; target: number; rgb: string; speed: number };

export function initGrid(canvas: HTMLCanvasElement) {
	const ctx = canvas.getContext('2d');
	if (!ctx) return;
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	let w = 0;
	let h = 0;
	let dpr = 1;
	let mx = -1e4;
	let my = -1e4;
	let frame = 0;
	let last = 0;
	const glows: Glow[] = [];
	const ACCENTS = accents();
	const trail = new Map<string, Glow>();

	const resize = () => {
		dpr = Math.min(devicePixelRatio || 1, 2);
		w = innerWidth;
		h = innerHeight;
		canvas.width = w * dpr;
		canvas.height = h * dpr;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		kick();
	};

	/** Linien starten an der Fenstermitte, damit das Raster symmetrisch sitzt. */
	const ox = () => ((w / 2) % CELL) - CELL;
	const oy = () => -(scrollY % CELL);

	const draw = (t: number) => {
		frame = 0;
		const dt = Math.min(64, t - (last || t));
		last = t;
		ctx.clearRect(0, 0, w, h);
		const x0 = ox();
		const y0 = oy();

		// Glimmende Zellen (in Seitenkoordinaten, scrollen mit).
		let busy = false;
		for (let i = glows.length - 1; i >= 0; i--) {
			const g = glows[i];
			g.a += (g.target - g.a) * Math.min(1, g.speed * dt);
			if (g.target > 0 && Math.abs(g.a - g.target) < 0.004) g.target = 0;
			if (g.target === 0 && g.a < 0.003) {
				glows.splice(i, 1);
				continue;
			}
			busy = true;
			ctx.fillStyle = `rgba(${g.rgb},${g.a})`;
			ctx.fillRect(x0 + g.x * CELL + 1, g.y * CELL - scrollY + 1, CELL - 1, CELL - 1);
		}
		for (const [key, g] of trail) {
			g.a *= Math.pow(0.992, dt);
			if (g.a < 0.004) {
				trail.delete(key);
				continue;
			}
			busy = true;
			ctx.fillStyle = `rgba(${g.rgb},${g.a})`;
			ctx.fillRect(x0 + g.x * CELL + 1, g.y * CELL - scrollY + 1, CELL - 1, CELL - 1);
		}

		// Linien.
		ctx.beginPath();
		for (let x = x0; x <= w; x += CELL) {
			ctx.moveTo(Math.round(x) + 0.5, 0);
			ctx.lineTo(Math.round(x) + 0.5, h);
		}
		for (let y = y0; y <= h; y += CELL) {
			ctx.moveTo(0, Math.round(y) + 0.5);
			ctx.lineTo(w, Math.round(y) + 0.5);
		}
		ctx.strokeStyle = LINE;
		ctx.lineWidth = 1;
		ctx.stroke();

		// Taschenlampe: dieselben Linien noch einmal, nur nahe am Cursor heller.
		if (mx > -1e3) {
			const r = CELL * 3.5;
			const grad = ctx.createRadialGradient(mx, my, 0, mx, my, r);
			grad.addColorStop(0, 'rgba(255,255,255,0.28)');
			grad.addColorStop(1, 'rgba(255,255,255,0)');
			ctx.strokeStyle = grad;
			ctx.stroke();
			const fill = ctx.createRadialGradient(mx, my, 0, mx, my, r);
			fill.addColorStop(0, 'rgba(255,255,255,0.035)');
			fill.addColorStop(1, 'rgba(255,255,255,0)');
			ctx.fillStyle = fill;
			ctx.fillRect(mx - r, my - r, r * 2, r * 2);
		}

		if (busy && !still) kick();
	};

	function kick() {
		if (!frame) frame = requestAnimationFrame(draw);
	}

	// Ab und zu glimmt eine Zelle im sichtbaren Bereich auf.
	const spawn = () => {
		if (document.hidden) return;
		const cols = Math.ceil(w / CELL) + 1;
		const rows = Math.ceil(h / CELL) + 1;
		const accent = Math.random() < 0.18;
		glows.push({
			x: Math.floor(Math.random() * cols),
			y: Math.floor(scrollY / CELL) + Math.floor(Math.random() * rows),
			a: 0,
			target: accent ? 0.22 : 0.09,
			rgb: accent ? ACCENTS[Math.floor(Math.random() * ACCENTS.length)] : '255,255,255',
			speed: 0.0015 + Math.random() * 0.002,
		});
		kick();
	};

	const move = (e: PointerEvent) => {
		if (e.pointerType !== 'mouse') return;
		mx = e.clientX;
		my = e.clientY;
		if (!still) {
			const cx = Math.floor((mx - ox()) / CELL);
			const cy = Math.floor((my + scrollY) / CELL);
			const key = `${cx}:${cy}`;
			const g = trail.get(key);
			if (g) g.a = Math.max(g.a, 0.05);
			else trail.set(key, { x: cx, y: cy, a: 0.05, target: 0, rgb: '255,255,255', speed: 0 });
		}
		kick();
	};

	addEventListener('resize', resize);
	addEventListener('scroll', kick, { passive: true });
	addEventListener('pointermove', move, { passive: true });
	document.documentElement.addEventListener('pointerleave', () => {
		mx = my = -1e4;
		kick();
	});
	resize();
	if (!still) setInterval(spawn, 450);
}
