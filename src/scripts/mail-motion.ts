/**
 * Grafik „Eingetragen“ (MailMotion.astro, Warteliste): Brief fliegt herein, landet, schaut sich um,
 * wird beim Scan vom Negativ ins Positiv entwickelt, die Falte wird zum Haken (zugleich kommt
 * „Eingetragen“), der Haken dreht ins Logo-L, die Augen werden zu den Balken, ein kleiner Brief
 * schießt aus dem Logo zu „Mail gesendet“. Gleiche Bewegung wie in Figma
 * („Warteliste / Grafik / Motion“): dieselben Formeln, hier je Bild ausgerechnet statt gebacken.
 * Koordinaten wie die Figma-Bühne (640 × 400). Drehwinkel wie in Figma (positiv = gegen den
 * Uhrzeigersinn), SVG dreht andersherum → überall -rot.
 */

// ---------- Kurven ----------
export function bez(x1: number, y1: number, x2: number, y2: number) {
	return (t: number) => {
		if (t <= 0) return 0;
		if (t >= 1) return 1;
		let lo = 0;
		let hi = 1;
		let u = t;
		for (let i = 0; i < 30; i++) {
			const x = 3 * (1 - u) * (1 - u) * u * x1 + 3 * (1 - u) * u * u * x2 + u * u * u;
			if (x < t) lo = u;
			else hi = u;
			u = (lo + hi) / 2;
		}
		return 3 * (1 - u) * (1 - u) * u * y1 + 3 * (1 - u) * u * u * y2 + u * u * u;
	};
}
const io = bez(0.65, 0, 0.35, 1);
const out = bez(0.22, 1, 0.36, 1);
const mid = bez(0.3, 0.6, 0.4, 1);
const lin = (x: number) => x;
const cl = (x: number) => Math.min(1, Math.max(0, x));
const L = (a: number, b: number, p: number) => a + (b - a) * p;
const seg = (t: number, a: number, b: number, e = io) => e(cl((t - a) / (b - a)));
export function spring(dt: number, w: number, z: number) {
	if (dt <= 0) return 0;
	const wd = w * Math.sqrt(1 - z * z);
	return 1 - Math.exp(-z * w * dt) * (Math.cos(wd * dt) + ((z * w) / wd) * Math.sin(wd * dt));
}
function wob(t: number, t0: number, amp: number, f: number, dec: number) {
	const d = t - t0;
	return d > 0 ? amp * Math.sin(2 * Math.PI * f * d) * Math.exp(-dec * d) : 0;
}
export function blink(t: number, t0: number, c = 0.07, h = 0.03, o = 0.12) {
	if (t < t0 || t > t0 + c + h + o) return 1;
	if (t < t0 + c) return 1 - io((t - t0) / c);
	if (t < t0 + c + h) return 0;
	return io((t - t0 - c - h) / o);
}

// ---------- Takt (Sekunden) ----------
const TI = 0.62; // Aufprall
const POP = 0.72; // Augen gehen auf
const HA = 1.0; // Hüpfer: Ausholen
const HT = 1.1; // Absprung
const HL = 1.38; // Landung
const S0 = 1.45; // Scan beginnt
const S1 = 1.9; // Scan fertig
const PC = 1.62; // Falte wird zum Haken
const SL = 1.85; // Marke rückt nach links
const TX1 = 1.9; // „Eingetragen“
const P2 = 2.55; // Haken wird zum L, Augen zu Balken
const ROT = 3.15; // Balken drehen
const M0 = 3.25; // kleiner Brief startet
const M1 = 3.6; // kleiner Brief landet
const TX2 = 3.5; // „Mail gesendet“
/** Endbild: ab hier steht alles (in Figma folgt danach der Ausklang der Schleife). */
export const MAIL_MOTION_END = 4.85;

// ---------- Maße ----------
const SE = 0.6; // Marke am Ende
const TXEND = -110; // Versatz der Marke am Ende
const TEXT_X = 288;
const ICO = { x: TEXT_X, y: 215.5 };
const LOGO = { x: 320 + TXEND, y: 200 };
const ECY = 72; // Augenhöhe im Brief
const ES = 16; // halber Augenabstand
const EW = 11;
const EH = 22;

// ---------- Brief: Flug und Landung ----------
const K = 6.4;
const G = (60 + 250 * TI) / (0.5 * TI * TI);
function flight(t: number) {
	const x = -470 * Math.exp(-K * t);
	const vx = 470 * K * Math.exp(-K * t);
	if (t >= TI) return { x, y: 0, vx, vy: 0 };
	return { x, y: -60 - 250 * t + 0.5 * G * t * t, vx, vy: -250 + G * t };
}
function fRot(t: number) {
	const f = flight(Math.min(t, TI - 1e-4));
	const th = (Math.atan2(f.vy, f.vx) * 180) / Math.PI;
	return -14 * Math.tanh((th * 0.3) / 14);
}
const rI = fRot(TI - 1e-4);
function envA(t: number) {
	const f = flight(t);
	let rot = t < TI ? fRot(t) : rI * Math.exp(-8 * (t - TI)) * Math.cos(2 * Math.PI * 2.6 * (t - TI));
	let sy = 1 - wob(t, TI, 0.22, 3, 8);
	if (t >= HA && t < HT) sy -= 0.09 * Math.sin(((Math.PI / 2) * (t - HA)) / (HT - HA));
	else if (t >= HT && t < HL) {
		const a = seg(t, HT, HT + 0.07, out);
		const b = seg(t, HT + 0.07, HL - 0.03, io);
		sy *= 0.91 + 0.15 * a - 0.06 * b;
	}
	sy -= wob(t, HL, 0.08, 3.4, 10);
	const sx = 1 / Math.sqrt(sy);
	const tau = t >= HT && t < HL ? (t - HT) / (HL - HT) : -1;
	let hop = 0;
	if (tau >= 0) {
		hop = -22 * 4 * tau * (1 - tau);
		rot += -7 * Math.sin(Math.PI * tau);
	}
	return { tx: f.x, ty: f.y + hop + 52 * (1 - sy), rot, sx, sy, air: Math.max(0, -(f.y + hop)) };
}

// ---------- Blick: Ziel je Zeit, Feder folgt (vorab als Tabelle) ----------
const scanRel = (t: number) => L(225, 415, seg(t, S0, S1)) - 320;
const gxT = (t: number) => (t < POP ? 10 : t < 1.4 ? 0 : t < 1.97 ? 9 * Math.tanh(scanRel(t) / 55) : 0);
const gyT = (t: number) => (t < POP ? -1 : t > 1.05 && t < 1.3 ? -5 : 0);
const DT = 1 / 480;
const N = Math.ceil(MAIL_MOTION_END / DT) + 2;
const GX = new Float64Array(N);
const GY = new Float64Array(N);
{
	let x = 10;
	let v = 0;
	let y = -1;
	let u = 0;
	const w = 17;
	const z = 0.78;
	for (let i = 0; i < N; i++) {
		const t = i * DT;
		GX[i] = x;
		GY[i] = y;
		v += (w * w * (gxT(t) - x) - 2 * z * w * v) * DT;
		x += v * DT;
		u += (w * w * (gyT(t) - y) - 2 * z * w * u) * DT;
		y += u * DT;
	}
}
function look(table: Float64Array, t: number) {
	const f = Math.max(0, t / DT);
	const i = Math.min(N - 2, Math.floor(f));
	const r = Math.min(1, f - i);
	return table[i] * (1 - r) + table[i + 1] * r;
}

// ---------- Gesicht: Augen und Falte (Mund → Haken → L) ----------
function face(t: number) {
	const pp = spring(t - (P2 - 0.05), 9, 0.8);
	const ps = spring(t - (P2 + 0.07), 10, 0.74);
	let open = t < POP ? 0 : spring(t - POP, 16, 0.45);
	if (t > HA && t < HT) open *= 1 - 0.35 * Math.sin((Math.PI * (t - HA)) / (HT - HA));
	if (t > HT && t < HL) open *= 1 + 0.12 * Math.sin((Math.PI * (t - HT)) / (HL - HT));
	open *= blink(t, 1.42);
	const hap = seg(t, 1.84, 1.96) * (1 - seg(t, 2.3, 2.42));
	open *= 1 - hap;
	const gx = look(GX, t);
	const gy = look(GY, t);
	const tiltBase = (t < POP ? -14 : -14 * Math.exp(-9 * (t - POP))) - 0.9 * gx;
	const faceW = L(13, EW, cl(open));
	const faceH = 4 + (EH - 4) * open;
	const fade = 1 - cl(ps * 1.6);

	const pc = spring(t - PC, 13, 0.78);
	const p2 = spring(t - P2, 10, 0.76);
	const smile = t > POP && t < POP + 0.5 ? Math.sin((Math.PI * (t - POP)) / 0.5) : 0;
	const tick = t > 1.88 && t < 2.22 ? Math.sin((Math.PI * (t - 1.88)) / 0.34) : 0;
	const C = (a: number, b: number, c: number) => L(L(a, b, pc), c, p2);
	const h = C(7, 14, 40) + 3 * tick;
	return {
		cx: L(100 + gx, 65, pp),
		cy: L(ECY + gy, 65, pp),
		s: L(ES, 25, ps),
		ew: L(faceW, 40, ps),
		eh: L(faceH, 90, ps),
		er: L(Math.min(faceW, faceH) / 2, 3, cl(ps)),
		rotL: (tiltBase + 22 * hap) * fade,
		rotR: (tiltBase - 22 * hap) * fade,
		arot: -90 * spring(t - ROT, 12, 0.72),
		jx: C(100, 106, 160),
		jy: C(109.875, 126, 160) + 4 * smile,
		lenL: C(71.27, 34, 80),
		lenR: C(71.27, 70, 80),
		h,
		mr: Math.min(C(3.5, 7, 3), h / 2),
		rl: L(-35.36, -45, pc) + 45 * p2,
		rr: L(35.36, 45, pc) + 45 * p2,
	};
}

// ---------- Positiv: Marke, kleiner Brief, Texte ----------
function envB(t: number) {
	const se = spring(t - SL, 9, 0.85);
	const th = t > ROT + 0.2 && t < ROT + 0.48 ? Math.sin((Math.PI * (t - ROT - 0.2)) / 0.28) : 0;
	return { sc: (1 - (1 - SE) * se) * (1 + 0.04 * th), tx: TXEND * se, se };
}
function mini(t: number, del = 0) {
	const tt = t - del;
	const u = mid(cl((tt - M0) / (M1 - M0)));
	const sx0 = LOGO.x - (ICO.x + 11);
	const sy0 = LOGO.y - (ICO.y + 7.5);
	const speed =
		tt > M0 && tt < M1
			? (Math.hypot(sx0, sy0 + 30) * (mid(cl((tt + 0.01 - M0) / (M1 - M0))) - mid(cl((tt - 0.01 - M0) / (M1 - M0))))) / 0.02
			: 0;
	return {
		tx: sx0 * (1 - u),
		ty: sy0 * (1 - u) - 30 * 4 * u * (1 - u),
		rot: 16 * (1 - u) - 6 * wob(tt, M1, 1, 3, 9),
		sc: 0.4 + 0.6 * u,
		op: cl((tt - M0) / 0.06),
		speed,
	};
}
/** Breite des Positivs (Maske von links): springt beim Scan mit, danach ganz offen. */
const wipe = (t: number) => (t < S0 ? 0 : t < S1 ? L(225, 415, seg(t, S0, S1)) : t < S1 + 0.03 ? 415 : 640);
function scanOpacity(t: number) {
	if (t < S0 - 0.05) return 0;
	if (t < S0 + 0.05) return (t - (S0 - 0.05)) / 0.1;
	if (t < S1 - 0.08) return 1;
	if (t < S1 + 0.05) return 1 - (t - (S1 - 0.08)) / 0.13;
	return 0;
}

// ---------- Zeichnen ----------
const f2 = (n: number) => Math.round(n * 100) / 100;
/** Figma-Knoten mit Box (x, y, w, h): verschieben, um die Mitte drehen und skalieren. */
const box = (x: number, y: number, w: number, h: number, tx = 0, ty = 0, rot = 0, sx = 1, sy = sx) =>
	`translate(${f2(x + tx + w / 2)} ${f2(y + ty + h / 2)}) rotate(${f2(-rot)}) scale(${f2(sx * 1000) / 1000} ${f2(sy * 1000) / 1000}) translate(${-w / 2} ${-h / 2})`;

interface Parts {
	shadow: SVGElement;
	echoes: SVGElement[];
	envA: SVGElement;
	wipe: SVGRectElement;
	envB: SVGElement;
	ghost: SVGElement;
	mini: SVGElement;
	miniEchoes: SVGElement[];
	scan: SVGElement;
	row1: SVGElement;
	row2: SVGElement;
	faces: { eyes: SVGElement; eyeL: SVGRectElement; eyeR: SVGRectElement; armL: SVGElement; armR: SVGElement; strokeL: SVGRectElement; strokeR: SVGRectElement }[];
}

function parts(svg: SVGSVGElement): Parts | null {
	const q = <T extends SVGElement>(sel: string, root: ParentNode = svg) => root.querySelector<T>(`[data-mm="${sel}"]`);
	const all = (sel: string) => [...svg.querySelectorAll<SVGElement>(`[data-mm="${sel}"]`)];
	const faces = [...svg.querySelectorAll<SVGElement>('[data-mm-face]')].map((root) => ({
		eyes: q('eyes', root)!,
		eyeL: q<SVGRectElement>('eye-l', root)!,
		eyeR: q<SVGRectElement>('eye-r', root)!,
		armL: q('arm-l', root)!,
		armR: q('arm-r', root)!,
		strokeL: q<SVGRectElement>('stroke-l', root)!,
		strokeR: q<SVGRectElement>('stroke-r', root)!,
	}));
	const p = {
		shadow: q('shadow'),
		echoes: all('echo'),
		envA: q('env-a'),
		wipe: q<SVGRectElement>('wipe'),
		envB: q('env-b'),
		ghost: q('ghost'),
		mini: q('mini'),
		miniEchoes: all('mini-echo'),
		scan: q('scan'),
		row1: q('row-1'),
		row2: q('row-2'),
		faces,
	};
	return Object.values(p).every(Boolean) && faces.every((f) => Object.values(f).every(Boolean)) ? (p as Parts) : null;
}

function setRect(el: SVGRectElement, w: number, h: number, r: number, x = -w / 2, y = -h / 2) {
	el.setAttribute('x', String(f2(x)));
	el.setAttribute('y', String(f2(y)));
	el.setAttribute('width', String(f2(Math.max(0, w))));
	el.setAttribute('height', String(f2(Math.max(0, h))));
	el.setAttribute('rx', String(f2(Math.max(0, r))));
}

function draw(p: Parts, t: number) {
	const a = envA(t);
	p.envA.setAttribute('transform', box(220, 100, 200, 200, a.tx, a.ty, a.rot, a.sx, a.sy));
	p.shadow.setAttribute('transform', box(250, 255, 140, 12, a.tx, 0, 0, Math.max(0.3, 1 - a.air / 320) * a.sx, 1));
	p.shadow.style.opacity = String(f2(0.16 * cl(1 - a.air / 240) * cl((t - 0.05) / 0.2)));

	const DL = [0.04, 0.08, 0.12];
	const AL = [0.3, 0.17, 0.08];
	p.echoes.forEach((el, k) => {
		const u = Math.max(0, t - DL[k]);
		const f = flight(u);
		el.setAttribute('transform', box(245, 148, 150, 104, f.x, Math.min(0, f.y), u < TI ? fRot(u) : rI));
		el.style.opacity = String(t < DL[k] || u >= TI ? 0 : f2(AL[k] * cl(Math.hypot(f.vx, f.vy) / 1200)));
	});

	const fc = face(t);
	for (const f of p.faces) {
		// Augen: Paar im Rahmen (300 × 300, Mitte auf Augenhöhe), jedes Auge um seine Mitte.
		f.eyes.setAttribute('transform', box(-50, ECY - 150, 300, 300, fc.cx - 100, fc.cy - ECY, fc.arot));
		f.eyeL.setAttribute('transform', `translate(${f2(150 - fc.s)} 150) rotate(${f2(-fc.rotL)})`);
		f.eyeR.setAttribute('transform', `translate(${f2(150 + fc.s)} 150) rotate(${f2(-fc.rotR)})`);
		setRect(f.eyeL, fc.ew, fc.eh, fc.er);
		setRect(f.eyeR, fc.ew, fc.eh, fc.er);
		// Falte: zwei Striche am Gelenk, links nach links, rechts nach rechts.
		f.armL.setAttribute('transform', `translate(${f2(fc.jx)} ${f2(fc.jy)}) rotate(${f2(-fc.rl)})`);
		f.armR.setAttribute('transform', `translate(${f2(fc.jx)} ${f2(fc.jy)}) rotate(${f2(-fc.rr)})`);
		setRect(f.strokeL, fc.lenL + fc.h, fc.h, fc.mr, -fc.lenL - fc.h / 2, -fc.h / 2);
		setRect(f.strokeR, fc.lenR + fc.h, fc.h, fc.mr, -fc.h / 2, -fc.h / 2);
	}

	p.wipe.setAttribute('width', String(f2(wipe(t))));
	const sx = L(225, 415, seg(t, S0, S1));
	p.scan.setAttribute('transform', `translate(${f2(sx - 30)} 115)`);
	p.scan.style.opacity = String(f2(scanOpacity(t)));

	const ghostK = seg(t, S1, S1 + 0.6, lin);
	p.ghost.style.opacity = String(f2(0.08 * (1 - ghostK)));
	p.ghost.setAttribute('transform', box(25, 48, 150, 104, 0, 0, 0, 1 + 0.15 * seg(t, S1, S1 + 0.6, out)));
	const b = envB(t);
	p.envB.setAttribute('transform', box(220, 100, 200, 200, b.tx, 0, 0, b.sc));

	const m = mini(t);
	p.mini.setAttribute('transform', box(ICO.x, ICO.y, 22, 15, m.tx, m.ty, m.rot, m.sc));
	p.mini.style.opacity = String(f2(m.op));
	const MDL = [0.03, 0.06, 0.09];
	const MAL = [0.3, 0.17, 0.08];
	p.miniEchoes.forEach((el, k) => {
		const e = mini(t, MDL[k]);
		el.setAttribute('transform', box(ICO.x, ICO.y, 22, 15, e.tx, e.ty, e.rot, e.sc));
		el.style.opacity = String(f2(MAL[k] * cl(e.speed / 500) * e.op));
	});

	// „Eingetragen“ fährt an der rechten Kante der Marke mit, solange die nach links rückt.
	const follow = 320 + TXEND * b.se + 80 * (1 - (1 - SE) * b.se) - (320 + TXEND + 80 * SE);
	p.row1.setAttribute('transform', `translate(${f2(follow)} ${f2(22 * (1 - spring(t - TX1, 12, 0.8)))})`);
	p.row1.style.opacity = String(f2(seg(t, TX1, TX1 + 0.3, out)));
	p.row2.setAttribute('transform', `translate(0 ${f2(10 * (1 - spring(t - TX2, 12, 0.8)))})`);
	p.row2.style.opacity = String(f2(0.6 * seg(t, TX2, TX2 + 0.3, out)));
}

export interface MailMotion {
	/** Von vorn abspielen, bleibt am Ende auf dem Endbild stehen. */
	play(): void;
	/** Bild zur Zeit t (Sekunden) zeigen, ohne abzuspielen. */
	seek(t: number): void;
	stop(): void;
}

export function mailMotion(svg: SVGSVGElement): MailMotion | null {
	const p = parts(svg);
	if (!p) return null;
	let frame = 0;
	// Rahmen (MailMotion.astro): Flug, gelandet, Endbild. Beim Neustart ohne Übergang zurück.
	const box = svg.parentElement;
	const render = (t: number, instant = false) => {
		draw(p, t);
		const stage = t < TI ? 'fly' : t < SL ? 'land' : 'rest';
		if (!box || box.dataset.stage === stage) return;
		if (instant) box.toggleAttribute('data-instant', true);
		box.dataset.stage = stage;
		if (instant) {
			void box.offsetHeight;
			box.removeAttribute('data-instant');
		}
	};
	const stop = () => {
		cancelAnimationFrame(frame);
		frame = 0;
	};
	const seek = (t: number) => {
		stop();
		render(Math.min(MAIL_MOTION_END, Math.max(0, t)), true);
	};
	const play = () => {
		stop();
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
			render(MAIL_MOTION_END, true);
			return;
		}
		let start = 0;
		const tick = (now: number) => {
			if (!start) start = now;
			const t = (now - start) / 1000;
			render(Math.min(t, MAIL_MOTION_END));
			frame = t < MAIL_MOTION_END ? requestAnimationFrame(tick) : 0;
		};
		render(0, true);
		frame = requestAnimationFrame(tick);
	};
	return { play, seek, stop };
}
