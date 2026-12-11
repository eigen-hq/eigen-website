/**
 * Maskottchen im Kontakt: das Eigen-Zeichen als Gesicht, wie in der Grafik der Warteliste
 * (mail-motion.ts), nur rückwärts: In Ruhe ist es das Logo (zwei Balken, das L), sobald es
 * zuhört, werden die Balken zu Augen und das L zum Lächeln. Beim Tippen liest es stattdessen:
 * Augen schmal und konzentriert, Mund gerade, Blick folgt dem Text, nickt bei jedem Anschlag
 * (tap). So sieht man schon am Gesicht, ob es zuhört oder mitliest. Es fliegt zu dem, was gerade
 * geschrieben wird (Zusammenfassung, Antwort), wippt beim Schreiben, blinzelt, und die Augen
 * gehen mit der Stimme mit. Koordinaten im Zeichen 160 × 160 (Logo-Datei 32 × 32, mal 5).
 * Eine Schleife je Maskottchen, läuft nur, solange es sichtbar ist; stop() beendet sie.
 */
import { blink } from './mail-motion';

/** Wohin und wie groß (Pixel, relativ zum Elternelement des Maskottchens). */
export interface Spot {
	x: number;
	y: number;
	size: number;
}

export interface Mood {
	/** 0 Logo, 1 Gesicht. */
	face: number;
	/** Blickrichtung, -1…1 je Achse. */
	look: { x: number; y: number };
	/** Pegel der Stimme 0…1 (Augen gehen mit). */
	level: number;
	/** Schreibt gerade: wippt, schaut aufs Geschriebene. */
	writing: boolean;
	/** 0 hört zu (Lächeln, große Augen), 1 liest mit (schmale Augen, gerader Mund). */
	read: number;
}

export interface Mascot {
	go(spot: Spot, instant?: boolean): void;
	mood(m: Partial<Mood>): void;
	/** Ein Tastenanschlag: kurzes Nicken. */
	tap(): void;
	stop(): void;
}

const BASE = 64;
const L = (a: number, b: number, p: number) => a + (b - a) * p;
const f2 = (n: number) => Math.round(n * 100) / 100;

function setRect(el: SVGRectElement, w: number, h: number, r: number, x = -w / 2, y = -h / 2) {
	el.setAttribute('x', String(f2(x)));
	el.setAttribute('y', String(f2(y)));
	el.setAttribute('width', String(f2(Math.max(0, w))));
	el.setAttribute('height', String(f2(Math.max(0, h))));
	el.setAttribute('rx', String(f2(Math.max(0, Math.min(r, w / 2, h / 2)))));
}

/** Gedämpfte Feder je Wert, Schritt dt (Sekunden). */
class Follow {
	v = 0;
	constructor(
		public x: number,
		private w = 9,
		private z = 0.82,
	) {}
	step(target: number, dt: number) {
		this.v += (this.w * this.w * (target - this.x) - 2 * this.z * this.w * this.v) * dt;
		this.x += this.v * dt;
		return this.x;
	}
	set(x: number) {
		this.x = x;
		this.v = 0;
	}
}

export function mascot(el: HTMLElement): Mascot | null {
	const q = (k: string) => el.querySelector<SVGElement>(`[data-ms="${k}"]`);
	const eyeL = q('eye-l') as SVGRectElement | null;
	const eyeR = q('eye-r') as SVGRectElement | null;
	const armL = q('arm-l');
	const armR = q('arm-r');
	const strokeL = q('stroke-l') as SVGRectElement | null;
	const strokeR = q('stroke-r') as SVGRectElement | null;
	if (!eyeL || !eyeR || !armL || !armR || !strokeL || !strokeR) return null;

	const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
	const target: Spot = { x: 0, y: 0, size: BASE };
	const m: Mood = { face: 0, look: { x: 0, y: 0 }, level: 0, writing: false, read: 0 };
	const px = new Follow(0, 8, 0.78);
	const py = new Follow(0, 8, 0.78);
	const ps = new Follow(BASE, 10, 0.85);
	const pose = new Follow(0, 11, 0.7);
	const gx = new Follow(0, 14, 0.8);
	const gy = new Follow(0, 14, 0.8);
	const lv = new Follow(0, 18, 0.9);
	const rd = new Follow(0, 12, 0.8);
	const nod = new Follow(0, 22, 0.35);
	let placed = false;
	let frame = 0;
	let last = 0;
	let t = 0;
	let nextBlink = 1.5;
	let blinkAt = -1;
	let visible = true;

	const draw = () => {
		const dt = Math.min(0.05, last ? (performance.now() - last) / 1000 : 0.016);
		last = performance.now();
		t += dt;

		const x = reduce ? px.x : px.step(target.x, dt);
		const y = reduce ? py.x : py.step(target.y, dt);
		const size = reduce ? ps.x : ps.step(target.size, dt);
		const p = reduce ? m.face : pose.step(m.face, dt);
		const lx = gx.step(m.writing ? -0.4 : m.look.x, dt);
		const ly = gy.step(m.writing ? 0.7 : m.look.y, dt);
		const lev = lv.step(m.level, dt);
		const r = reduce ? m.read : rd.step(m.read, dt);
		const n = reduce ? 0 : nod.step(0, dt);

		// Flug: neigt sich in die Richtung, streckt sich mit dem Tempo.
		const speed = Math.hypot(px.v, py.v);
		const tilt = reduce ? 0 : Math.max(-18, Math.min(18, px.v * 0.04));
		const stretch = reduce ? 0 : Math.min(0.18, speed / 4000);
		const bob = m.writing && !reduce ? Math.sin(t * 16) * 0.06 : 0;
		el.style.transform =
			`translate(${f2(x)}px, ${f2(y + bob * size)}px) rotate(${f2(tilt)}deg) ` +
			`scale(${f2((size / BASE) * (1 - stretch / 2) * 1000) / 1000}, ${f2((size / BASE) * (1 + stretch) * 1000) / 1000})`;

		// Blinzeln nur als Gesicht, alle paar Sekunden.
		if (t > nextBlink) {
			blinkAt = t;
			nextBlink = t + 2.5 + Math.random() * 3;
		}
		const open = reduce ? 1 : blink(t, blinkAt);

		// Augen: Logo-Balken (90 × 40, übereinander) → Augen (26 × 58, nebeneinander).
		// Lesen: breiter und flach (32 × 24), wie zusammengekniffen.
		const eyeW = L(90, L(26, 32, r), p);
		const eyeH = L(40, L(58 * (1 + 0.3 * lev), 24, r) * (0.15 + 0.85 * open), p);
		const ex = 9 * lx * p;
		const ey = (6 * ly + L(0, 6, r) + 10 * n) * p;
		eyeL.setAttribute('transform', `translate(${f2(L(45, 52, p) + ex)} ${f2(L(20, 56, p) + ey)})`);
		eyeR.setAttribute('transform', `translate(${f2(L(45, 108, p) + ex)} ${f2(L(70, 56, p) + ey)})`);
		setRect(eyeL, eyeW, eyeH, L(5, L(13, 12, r), p));
		setRect(eyeR, eyeW, eyeH, L(5, L(13, 12, r), p));

		// Mund: das L (Gelenk unten rechts, Arm nach links und nach oben) → Lächeln (V).
		// Lesen: kurzer gerader Strich, konzentriert.
		const talk = m.writing && !reduce ? 3 * Math.max(0, Math.sin(t * 9)) : 0;
		const h = L(40, 15, p);
		const jx = L(140, 80 + ex * 0.6, p);
		const jy = L(140, L(128, 122, r) + ey * 0.5 + talk, p);
		const len = L(80, L(30 + 8 * lev, 12, r), p);
		armL.setAttribute('transform', `translate(${f2(jx)} ${f2(jy)}) rotate(${f2(L(0, L(30, 0, r), p))})`);
		armR.setAttribute('transform', `translate(${f2(jx)} ${f2(jy)}) rotate(${f2(L(-90, L(-30, 0, r), p))})`);
		setRect(strokeL, len + h, h, L(5, h / 2, p), -len - h / 2, -h / 2);
		setRect(strokeR, len + h, h, L(5, h / 2, p), -h / 2, -h / 2);
	};

	const loop = () => {
		draw();
		frame = visible ? requestAnimationFrame(loop) : 0;
	};
	const wake = () => {
		if (!frame && visible) {
			last = 0;
			frame = requestAnimationFrame(loop);
		}
	};

	const io = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (visible) wake();
	});
	io.observe(el.parentElement ?? el);

	return {
		go(spot, instant = false) {
			Object.assign(target, spot);
			if (instant || !placed || reduce) {
				px.set(spot.x);
				py.set(spot.y);
				ps.set(spot.size);
				placed = true;
			}
			el.style.visibility = 'visible';
			wake();
		},
		mood(next) {
			Object.assign(m, next);
			if (reduce) pose.set(m.face);
			wake();
		},
		tap() {
			nod.v += 3;
			wake();
		},
		stop() {
			cancelAnimationFrame(frame);
			frame = 0;
			visible = false;
			io.disconnect();
		},
	};
}

/** Kurzer Hüpfer nach oben, wenn etwas fertig ist: einfach das Ziel kurz anheben. */
export function hop(m: Mascot, spot: Spot) {
	m.go({ ...spot, y: spot.y - spot.size * 0.35 });
	setTimeout(() => m.go(spot), 160);
}

