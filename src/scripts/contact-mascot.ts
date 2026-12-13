/**
 * Maskottchen im Kontakt: das Eigen-Zeichen als Gesicht, wie in der Grafik der Warteliste
 * (mail-motion.ts), nur rückwärts: In Ruhe ist es das Logo (zwei Balken, das L), sobald es
 * zuhört, werden die Balken zu Augen und das L zum Lächeln. Beim Tippen liest es stattdessen
 * mit: etwas kleinere Augen, leichtes Lächeln, Blick folgt der Schreibmarke, nickt bei jedem
 * Anschlag (tap). Dazu kurze Reaktionen auf das Getippte (react, siehe REACTIONS und
 * contact-reactions.ts): staunt bei „!!!“, legt den Kopf schief bei „?“, lacht bei „:)“ usw.
 * So sieht man schon am Gesicht, ob es zuhört oder mitliest. Beim Sprechen sitzt es fest oben
 * rechts an der Zusammenfassung und hält einen Block (pad); schreibt es mit (writing), fährt
 * der Stift über den Block und Zeilen entstehen. Antworten aus den FAQ bringt es selbst: Es
 * trägt eine kleine Karte (carry) hin und legt sie ab. Es blinzelt, und die Augen gehen mit
 * der Stimme mit. Koordinaten im Zeichen 160 × 160 (Logo-Datei 32 × 32, mal 5).
 * Eine Schleife je Maskottchen, läuft nur, solange es sichtbar ist und sich etwas bewegt; in
 * Ruhe schläft sie bis zum nächsten Blinzeln. stop() beendet sie.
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
	/** Schreibt gerade: Stift fährt über den Block, schaut darauf, wippt. */
	writing: boolean;
	/** Hält den Block (beim Sprechen). */
	pad: boolean;
	/** Trägt eine Karte (bringt eine Antwort). */
	carry: boolean;
	/** 0 hört zu (Lächeln, große Augen), 1 liest mit (etwas kleinere Augen, kleineres Lächeln). */
	read: number;
	/** Kopf zur Seite neigen, wohin es schaut (Grad). */
	turn: number;
}

/**
 * Kurze Reaktion: Abweichung vom Grundgesicht, blendet ein, hält, blendet aus (dur Sekunden).
 * Augen als Faktoren, Mund als Winkel (30 Lächeln, 0 gerade, negativ traurig) und Länge.
 */
interface Expr {
	dur: number;
	/** Augen breiter/höher (Faktor), links/rechts einzeln (Faktor auf die Höhe). */
	eyeW?: number;
	eyeH?: number;
	eyeL?: number;
	eyeR?: number;
	/** Augen hoch (negativ) oder runter, im Zeichen 160 × 160. */
	eyeY?: number;
	/** Mundwinkel in Grad (ersetzt den Grundwinkel). */
	smile?: number;
	/** Mund länger (+) oder kürzer (−). */
	mouth?: number;
	/** Kopf schief (Grad); wobble: hin und her. */
	tilt?: number;
	wobble?: boolean;
	/** Blick (ersetzt den Grundblick). scan: liest hin und her. */
	look?: { x: number; y: number };
	scan?: boolean;
	/** Größe (Faktor): kleiner = weicht zurück. */
	lean?: number;
	/** Wird kurz wieder zum Logo. */
	logo?: boolean;
	/** Hüpfer (Stärke) und Zittern (Stärke). */
	hop?: number;
	shake?: number;
}

/** Was es kann. Welche Zeichen was auslösen, steht in contact-reactions.ts. */
export const REACTIONS = {
	/** Ein Zeichen gelöscht: kurz zusammengekniffen. */
	oops: { dur: 0.35, eyeH: 0.7 },
	/** Mehrere gelöscht: Augen zu, Mund gerade, kurzes Kopfschütteln. */
	erase: { dur: 0.7, eyeH: 0.45, smile: 0, mouth: -6, shake: 0.6 },
	/** Viel auf einmal weg: weicht zurück, große Augen. */
	whoosh: { dur: 0.9, eyeH: 1.3, lean: 0.9, smile: 0, hop: 0.6 },
	/** Neue Zeile: kleines Nicken, Blick springt nach links. */
	newline: { dur: 0.35, look: { x: -1, y: 1 }, hop: -0.3 },
	/** „!“, „!!“, „!!!“: immer mehr Staunen und Freude. */
	bang1: { dur: 0.45, eyeH: 1.15, hop: 0.6 },
	bang2: { dur: 0.7, eyeH: 1.3, smile: 34, mouth: 4, hop: 1 },
	bang3: { dur: 1, eyeH: 1.45, eyeW: 1.1, smile: 40, mouth: 10, hop: 1.4, shake: 0.8 },
	/** „?“: Kopf schief, eine Braue hoch, schaut nach oben. „??“ mehr. */
	ask: { dur: 1.1, tilt: 12, eyeL: 0.85, eyeR: 1.2, look: { x: 0.3, y: -0.4 } },
	ask2: { dur: 1.3, tilt: 18, eyeL: 0.75, eyeR: 1.3, look: { x: 0.5, y: -0.7 }, smile: 8 },
	/** „...“: überlegt, schaut nach oben rechts. */
	think: { dur: 1.5, look: { x: 0.9, y: -0.9 }, smile: 4, mouth: -10, eyeH: 0.9 },
	/** „:)“ und freundliche Emojis: lacht mit (^^-Augen). */
	happy: { dur: 1.3, eyeH: 0.38, eyeW: 1.15, eyeY: -4, smile: 38, mouth: 8, hop: 0.6 },
	/** „:D“, „haha“, „😂“: lacht laut. */
	laugh: { dur: 1.4, eyeH: 0.32, eyeW: 1.2, eyeY: -4, smile: 44, mouth: 14, hop: 1, shake: 0.6 },
	/** „;)“: zwinkert zurück. */
	wink: { dur: 1, eyeL: 0.12, smile: 34, tilt: 6 },
	/** „:o“, 😮: staunt mit offenem Mund (kleiner, runder Mund). */
	wow: { dur: 1, eyeH: 1.4, eyeW: 1.05, smile: 50, mouth: -16, hop: 0.5 },
	/** „:(“: fühlt mit. */
	sad: { dur: 1.4, smile: -22, eyeH: 0.8, eyeY: 3, tilt: -6 },
	/** WORT IN GROSSBUCHSTABEN: erschrickt, weicht zurück. */
	shout: { dur: 0.8, eyeH: 1.35, eyeW: 0.8, smile: -6, mouth: -8, lean: 0.88, shake: 0.5 },
	/** „Hallo“, „Moin“ …: winkt mit dem ganzen Kopf. */
	hello: { dur: 1.1, smile: 36, mouth: 6, tilt: 10, wobble: true, hop: 0.8 },
	/** „Danke“: freut sich. */
	thanks: { dur: 1.3, eyeH: 0.38, eyeW: 1.15, eyeY: -4, smile: 40, mouth: 8, hop: 1 },
	/** „Eigen“: zeigt kurz, wer es eigentlich ist (wird zum Logo). */
	proud: { dur: 0.8, logo: true },
	/** „Fehler“, „Problem“, „Bug“ …: besorgt. */
	worry: { dur: 1.3, smile: -12, tilt: -8, eyeH: 0.9, eyeY: 2 },
	/** „dringend“, „sofort“, „asap“: hellwach. */
	urgent: { dur: 0.8, eyeH: 1.25, eyeW: 1.05, smile: 0, shake: 0.7 },
	/** Viel eingefügt: staunt und liest schnell hin und her. */
	paste: { dur: 1.8, eyeH: 1.3, lean: 0.92, scan: true, smile: 10, hop: 0.6 },
	/** Lange Nachricht (je 300 Zeichen): anerkennendes Nicken. */
	milestone: { dur: 0.9, eyeH: 1.15, smile: 34, hop: -0.6 },
	/** Antwort abgelegt: „bitte schön“, freut sich kurz. */
	deliver: { dur: 0.9, eyeH: 0.45, eyeW: 1.1, eyeY: -3, smile: 38, mouth: 6, hop: 0.5 },
} satisfies Record<string, Expr>;

export type Reaction = keyof typeof REACTIONS;

export interface Mascot {
	go(spot: Spot, instant?: boolean): void;
	mood(m: Partial<Mood>): void;
	/** Ein Tastenanschlag: kurzes Nicken. */
	tap(): void;
	/** Kurze Reaktion auf das Getippte. */
	react(name: Reaction): void;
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
	// Block, Stift und Karte: Zubehör, fehlt es, geht alles andere trotzdem.
	const pad = q('pad');
	const pen = q('pen');
	const lines = [0, 1, 2].map((i) => q(`line-${i}`) as SVGRectElement | null);
	const card = q('card');

	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	let reduce = motion.matches;
	const target: Spot = { x: 0, y: 0, size: BASE };
	const m: Mood = { face: 0, look: { x: 0, y: 0 }, level: 0, writing: false, pad: false, carry: false, read: 0, turn: 0 };
	const px = new Follow(0, 8, 0.78);
	const py = new Follow(0, 8, 0.78);
	const ps = new Follow(BASE, 10, 0.85);
	const pose = new Follow(0, 11, 0.7);
	const gx = new Follow(0, 14, 0.8);
	const gy = new Follow(0, 14, 0.8);
	const lv = new Follow(0, 18, 0.9);
	const rd = new Follow(0, 12, 0.8);
	const nod = new Follow(0, 22, 0.35);
	const bounce = new Follow(0, 13, 0.3);
	const tiltF = new Follow(0, 10, 0.6);
	const turnF = new Follow(0, 9, 0.75);
	const padF = new Follow(0, 12, 0.8);
	const cardF = new Follow(0, 14, 0.75);
	/** Fortschritt auf dem Block: 0…3 Zeilen, dann kurz Pause, dann neue Seite. */
	let written = 0;
	let expr: Expr | null = null;
	let exprAt = 0;
	let tapAt = -1;
	let placed = false;
	let frame = 0;
	let last = 0;
	let t = 0;
	let nextBlink = 1.5;
	let blinkAt = -1;
	let visible = true;
	/** Bilder in Folge ohne Bewegung; ab ein paar davon schläft die Schleife. */
	let still = 0;
	let sleepTimer = 0;
	let sleptAt = 0;
	const springs = () => [px, py, ps, pose, gx, gy, lv, rd, nod, bounce, tiltF, turnF, padF, cardF];

	const draw = () => {
		reduce = motion.matches;
		const dt = Math.min(0.05, last ? (performance.now() - last) / 1000 : 0.016);
		last = performance.now();
		t += dt;

		const x = reduce ? px.x : px.step(target.x, dt);
		const y = reduce ? py.x : py.step(target.y, dt);
		const size = reduce ? ps.x : ps.step(target.size, dt);
		const p = reduce ? m.face : pose.step(m.face, dt);
		// Schreibt: schaut links runter auf den Block.
		const lx = gx.step(m.writing ? -0.85 : m.look.x, dt);
		const ly = gy.step(m.writing ? 0.45 : m.look.y, dt);
		const lev = lv.step(m.level, dt);
		const r = reduce ? m.read : rd.step(m.read, dt);
		const n = reduce ? 0 : nod.step(0, dt);

		// Reaktion: blendet schnell ein, hält, blendet aus.
		const age = t - exprAt;
		if (expr && age > expr.dur) expr = null;
		const e = !expr ? 0 : age < 0.08 ? age / 0.08 : age < expr.dur * 0.6 ? 1 : 1 - (age - expr.dur * 0.6) / (expr.dur * 0.4);
		const X = expr ?? { dur: 1 };
		const fx = (v: number | undefined, base = 1) => L(base, v ?? base, e);
		const hopY = reduce ? 0 : bounce.step(0, dt);
		const shake = reduce || !X.shake ? 0 : Math.sin(age * 42) * 3 * X.shake * e;
		const wob = X.wobble && !reduce ? Math.sin(age * 11) : 1;
		const etilt = reduce ? 0 : tiltF.step((X.tilt ?? 0) * e * wob, dt);
		const lean = fx(X.lean);
		const pf = X.logo ? p * (1 - Math.sin(Math.PI * Math.min(1, age / X.dur))) : p;

		// Flug: neigt sich in die Richtung, streckt sich mit dem Tempo.
		const speed = Math.hypot(px.v, py.v);
		const tilt = reduce ? 0 : Math.max(-18, Math.min(18, px.v * 0.04)) + etilt + turnF.step(m.turn, dt);
		const stretch = reduce ? 0 : Math.min(0.18, speed / 4000);
		const bob = m.writing && !reduce ? Math.sin(t * 16) * 0.025 : 0;
		const k = (size / BASE) * lean;
		// Zurückweichen/Hüpfen um die Mitte, nicht um die Ecke oben links.
		const cx = (size / 2) * (1 - lean);
		el.style.transform =
			`translate(${f2(x + cx + shake * (size / BASE))}px, ${f2(y + cx + bob * size + hopY * (size / BASE))}px) rotate(${f2(tilt)}deg) ` +
			`scale(${f2(k * (1 - stretch / 2) * 1000) / 1000}, ${f2(k * (1 + stretch) * 1000) / 1000})`;

		// Blinzeln nur als Gesicht, alle paar Sekunden.
		if (t > nextBlink) {
			blinkAt = t;
			nextBlink = t + 2.5 + Math.random() * 3;
		}
		const open = reduce ? 1 : blink(t, blinkAt);

		// Blick: Grundblick, bei Reaktion ersetzt; scan liest schnell hin und her.
		let gxv = lx;
		let gyv = ly;
		if (X.look) {
			gxv = L(lx, X.look.x, e);
			gyv = L(ly, X.look.y, e);
		}
		if (X.scan && !reduce) gxv = L(gxv, Math.sin(age * 9), e);

		// Augen: Logo-Balken (90 × 40, übereinander) → Augen (26 × 58, nebeneinander).
		// Lesen: etwas kleiner (28 × 46), aufmerksam statt müde.
		const eyeW = L(90, L(26, 28, r) * fx(X.eyeW), pf);
		const faceH = L(58 * (1 + 0.3 * lev), 46, r) * fx(X.eyeH) * (0.15 + 0.85 * open);
		// Beim Lesen gehen die Augen weiter zur Seite: man sieht, wohin es schaut.
		const ex = L(9, 16, r) * gxv * pf;
		const ey = (L(6, 9, r) * gyv + L(0, 3, r) + 10 * n + (X.eyeY ?? 0) * e) * pf;
		eyeL.setAttribute('transform', `translate(${f2(L(45, 52, pf) + ex)} ${f2(L(20, 56, pf) + ey)})`);
		eyeR.setAttribute('transform', `translate(${f2(L(45, 108, pf) + ex)} ${f2(L(70, 56, pf) + ey)})`);
		const rx = L(5, 13, pf);
		setRect(eyeL, eyeW, L(40, faceH * fx(X.eyeL), pf), rx);
		setRect(eyeR, eyeW, L(40, faceH * fx(X.eyeR), pf), rx);

		// Mund: das L (Gelenk unten rechts, Arm nach links und nach oben) → Lächeln (V).
		// Lesen: kleineres Lächeln. Negativer Winkel: traurig (Gelenk oben).
		const talk = m.writing && !reduce ? 3 * Math.max(0, Math.sin(t * 9)) : 0;
		const h = L(40, 15, pf);
		const base = L(30, 18, r);
		const angle = L(base, X.smile ?? base, e);
		const jx = L(140, 80 + ex * 0.6, pf);
		const jy = L(140, L(128, 125, r) + ey * 0.5 + talk - Math.min(0, angle) * 0.25, pf);
		const len = L(80, Math.max(6, L(30 + 8 * lev, 22, r) + (X.mouth ?? 0) * e), pf);
		armL.setAttribute('transform', `translate(${f2(jx)} ${f2(jy)}) rotate(${f2(L(0, angle, pf))})`);
		armR.setAttribute('transform', `translate(${f2(jx)} ${f2(jy)}) rotate(${f2(L(-90, -angle, pf))})`);
		setRect(strokeL, len + h, h, L(5, h / 2, pf), -len - h / 2, -h / 2);
		setRect(strokeR, len + h, h, L(5, h / 2, pf), -h / 2, -h / 2);

		// Block links neben dem Gesicht: wächst aus der Hand (Mitte rechts), Stift schreibt Zeilen.
		const pv = reduce ? (m.pad ? 1 : 0) : padF.step(m.pad ? 1 : 0, dt);
		if (pad) {
			pad.setAttribute('opacity', String(f2(Math.min(1, pv * 1.4))));
			pad.setAttribute('transform', `translate(-16 104) scale(${f2(Math.max(0.001, pv))}) translate(16 -104)`);
		}
		if (m.writing && !reduce) written = (written + dt * 1.3) % 3.8;
		const widths = [56, 48, 34];
		const shown = reduce ? [56, 48, 34] : widths.map((w, i) => Math.max(0, Math.min(w, (written - i) * w)));
		lines.forEach((line, i) => line?.setAttribute('width', String(f2(shown[i]))));
		if (pen) {
			// Spitze am Ende der Zeile, die gerade entsteht; zittert beim Schreiben, ruht sonst schräg.
			const row = Math.min(2, Math.floor(written));
			const tipX = -86 + shown[row];
			const tipY = 88 + row * 20 + (m.writing && !reduce ? Math.sin(t * 34) * 3 : -10);
			const lift = written > 3 ? -14 : 0;
			pen.setAttribute('transform', `translate(${f2(tipX)} ${f2(tipY + lift)}) rotate(${m.writing ? 24 : 34})`);
		}

		// Karte unter dem Gesicht, wie in den Armen getragen.
		const cv = reduce ? (m.carry ? 1 : 0) : cardF.step(m.carry ? 1 : 0, dt);
		if (card) {
			card.setAttribute('opacity', String(f2(Math.min(1, cv * 1.4))));
			card.setAttribute('transform', `translate(80 150) scale(${f2(Math.max(0.001, cv))}) translate(-80 -150)`);
		}
	};

	/** Ruhig: keine Reaktion, schreibt nicht, alle Federn stehen (Ziel erreicht, kein Tempo). */
	const settled = () =>
		!expr &&
		!m.writing &&
		t - blinkAt > 0.3 &&
		springs().every((f) => Math.abs(f.v) < 0.05) &&
		Math.abs(px.x - target.x) < 0.2 &&
		Math.abs(py.x - target.y) < 0.2 &&
		Math.abs(ps.x - target.size) < 0.2 &&
		Math.abs(padF.x - (m.pad ? 1 : 0)) < 0.01 &&
		Math.abs(cardF.x - (m.carry ? 1 : 0)) < 0.01;

	const loop = () => {
		draw();
		still = settled() ? still + 1 : 0;
		if (!visible) frame = 0;
		else if (still > 10) {
			// Schlafen bis zum nächsten Blinzeln (nur als Gesicht, sonst bis zum nächsten Anstoß).
			frame = 0;
			sleptAt = performance.now();
			if (m.face > 0.5 && !reduce) sleepTimer = window.setTimeout(wake, Math.max(0, nextBlink - t) * 1000);
		} else frame = requestAnimationFrame(loop);
	};
	function wake() {
		clearTimeout(sleepTimer);
		if (frame || !visible) return;
		// Verschlafene Zeit nachholen, damit Blinzeln im Takt bleibt.
		if (sleptAt) t += (performance.now() - sleptAt) / 1000;
		sleptAt = 0;
		still = 0;
		last = 0;
		frame = requestAnimationFrame(loop);
	}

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
			// Gehaltene Taste (30 Anschläge pro Sekunde): höchstens alle 120 ms nicken, nicht zittern.
			if (t - tapAt < 0.12) return;
			tapAt = t;
			nod.v = Math.min(nod.v + 3, 3);
			wake();
		},
		react(name) {
			const next = REACTIONS[name];
			const age = t - exprAt;
			// Dieselbe Reaktion läuft noch: nicht neu starten, nur halten (sonst springt sie zurück).
			if (expr === next && age < next.dur) {
				exprAt = t - Math.min(age, 0.08);
				return;
			}
			// Andere Reaktion mitten in einer laufenden: dort weiter, wo die Einblendung steht.
			const shown = !expr ? 0 : age < 0.08 ? age / 0.08 : age < expr.dur * 0.6 ? 1 : Math.max(0, 1 - (age - expr.dur * 0.6) / (expr.dur * 0.4));
			expr = next;
			exprAt = t - shown * 0.08;
			// Hüpfen: Stoß nach oben (positiv) oder unten (negativ, Nicken); nur aus der Ruhe.
			if (expr.hop && !reduce && Math.abs(bounce.v) < 80) bounce.v -= expr.hop * 260;
			wake();
		},
		stop() {
			clearTimeout(sleepTimer);
			cancelAnimationFrame(frame);
			frame = 0;
			visible = false;
			io.disconnect();
		},
	};
}
