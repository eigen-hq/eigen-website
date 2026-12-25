/**
 * Mails der Warteliste als HTML, nach dem Figma-Entwurf „Warteliste / Mail / Eingetragen“
 * (Datei Website, Seite Warteliste): graue Fläche, weiße Karte mit Logo, Titel, grauer
 * Unterzeile, Text, Kasten „Interesse an“, Linie, Hinweis zum Austragen; darunter der Fuß.
 * Mailprogramme können wenig CSS: Tabellen, Stile inline, keine Webfonts (Schrift fällt auf die
 * Systemschrift zurück), Logo als PNG im Anhang (cid), weil Gmail und Outlook kein SVG zeigen.
 */
import { contactEmail } from '../../website/src/data/contact';
import { config } from './config';

/** Die App sendet von ihrer eigenen Adresse (eigen-website@…, legt die Plattform fest). Mail an
 *  diese Adresse lehnt der Mailserver ab (app-no-reply): darum steht im Fuß jeder Mail, wohin
 *  Fragen gehen. */
const noReply = `Antworten auf diese Mail kommen nicht an. Fragen an ${contactEmail}.`;

/** Zeichen aus packages/brand/logo-mark.svg, 96 × 96 px, gezeigt in 24 × 24. */
const logoPng = 'iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAADAklEQVR4Aeyb7W7UQAxFt/BgLQ+G2IoHAx6Mj7lCK/UHIZm5nnGcHpRoV7u2xz6nQxBNPtz+/rm3l5/t/F381AyapY1R45AANfyltav37aX0oRk0i2YqMYga/lyi074my8wkATr7xjt/dJmZyjR6fudjHSJgjFtYFgLCUI4VQsAYt7AsBIShHCuEgDFuYVnvU0AYPr8QAnyGVgUEWPj8ZAT4DK0KCLDw+ckI8BlaFRBg4fOTEeAztCogwMLnJyPAZ2hVQICFz0+WgF9+mSMVlsaUmUkCvi5Fs2axMjNJgO4geG1cyvzUtF63Ds2gWTTTVsypPpcANaSGP7Y3T8VPzaBZ2hihh2p+axUj75tSzdtDQKvNsUFAoHSv0cvG96Mfq+YdAfv4BGo/aiziGQFj4KKyXhAQhXKwDgIGwUWlPQToQhN9lY/8F0NPLc0SxWd6HQlQw7rQRF/lpze/sYBm0UwbX6/9eG81CVDDe3HVvn+u0rAEVOm1p88yu/mqAnpkpcYiIBX/jf+KSOaPAARkE0hen2sAApIJJC/PDkDABAKFSrIDkmUhAAHJBJKXZwcgIJlA8vLsAAQkE0henh1wAgHfk3t418trB/y4IAHdoFtiLAnQHQQBDZ9iXu1mzaKZTtHQXhMSoBg1/NTeVD8/tRk0S3upcTwE1Oj2gl0iIFkqAhCQTCB5eXYAApIJJC/PDkBAMoHk5dkBpgA3HQEuQTMfASZANx0BLkEzHwEmQDcdAS5BMx8BJkA3HQH/Jzj9dwsI+LcAPWUp+NMf4V0lQMNUehJfvU6HL/crBAi+htFPldbkfENghQDBf7NkwNsLlVgh4EK44kdBQDzTrooI6MIVH4yAeKZdFRHQhSs+GAHxTLsqIqALV3wwAuKZdlVEQBeu+GAExDPtqtghoKsuwQcJIOAgqFlhCJhF9mBdBBwENSsMAbPIHqyLgIOgZoUhYBbZg3URcBDUrLAVAvTs7qz+y9ddIeCKT+JHiX9dIUB3Rejp9aiml9aZtJj+VhCT+x8AAAD//1pxfk4AAAAGSURBVAMAs97HPeJhn7gAAAAASUVORK5CYII=';
export const logoAttachment = { filename: 'eigen.png', content: logoPng, encoding: 'base64', cid: 'logo@eigen-platform.com' };

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

const planTitle: Record<string, string> = { kostenlos: 'Kostenlos', pro: 'Pro', business: 'Business', enterprise: 'Enterprise' };
export const planLabel = (plan: string) => planTitle[plan] ?? plan.charAt(0).toUpperCase() + plan.slice(1);

const font = "'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
/** Grau, das auch im Fuß auf der grauen Fläche gut zu lesen ist (5.1:1, WCAG 1.4.3). */
const muted = '#666666';
/** Akzentfarben der Marke für Schrift (packages/brand/tokens.css): Grün, Blau, Gelb, Rot. */
const ACCENT = ['#0a8540', '#0b77c9', '#9a6c00', '#dc2238'];

/** Ein Text im Akzent-Verlauf ohne CSS-Verlauf: jeder Buchstabe in seiner Farbe, von Grün bis Rot. */
function accentText(text: string) {
	const rgb = ACCENT.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)));
	const chars = [...text];
	return chars
		.map((char, index) => {
			if (char === ' ') return ' ';
			const along = (chars.length > 1 ? index / (chars.length - 1) : 0) * (rgb.length - 1);
			const from = Math.min(Math.floor(along), rgb.length - 2);
			const part = along - from;
			const color = rgb[from]!.map((channel, i) => Math.round(channel + (rgb[from + 1]![i]! - channel) * part));
			const hex = '#' + color.map((channel) => channel.toString(16).padStart(2, '0')).join('');
			return `<span style="color:${hex}">${escape(char)}</span>`;
		})
		.join('');
}

/** Rahmen: graue Fläche, Karte 600 px, Fuß. preheader erscheint in der Vorschau der Postfächer.
 *  leave: Link zum Austragen, sichtbar im Fuß rechts neben Impressum und Datenschutz wie auf der
 *  Website (Datenschutz: „Link zum Abmelden in jeder Mail“), derselbe wie im Kopf List-Unsubscribe. */
function frame(opts: { title: string; preheader: string; card: string; leave?: string }) {
	const site = config.publicUrl;
	return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light">
<title>${escape(opts.title)}</title>
<style>
	body{margin:0;padding:0;background:#f2f2f2}
	a{color:#000}
	/* Unterzeile im Akzent-Verlauf der Website (PanelTitle „accent“). Still: alle vier Farben über
	   die Zeile. Schimmernd, wo das Mailprogramm Animation kann (Apple Mail, iOS) – erst die Animation
	   zieht den Verlauf dreimal so breit. Ohne Verlauf in Schrift (Gmail, Outlook): jeder Buchstabe
	   in seiner Farbe des Verlaufs (accentText). */
	@supports ((-webkit-background-clip:text) or (background-clip:text)){.accent{background:linear-gradient(90deg,${ACCENT.join(',')});-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;animation:accent-shimmer 5s linear infinite}}
	@keyframes accent-shimmer{from{background-image:linear-gradient(90deg,${ACCENT.join(',')},${ACCENT[0]});background-size:300% 100%;background-position:300% 0}to{background-image:linear-gradient(90deg,${ACCENT.join(',')},${ACCENT[0]});background-size:300% 100%;background-position:0 0}}
	@media (prefers-reduced-motion:reduce){.accent{animation:none}}
	@media (max-width:620px){.card{border-radius:0!important}.pad{padding:32px 24px!important}.foot{padding:0 24px!important}.split{display:block!important;width:100%!important}.side{padding:24px 0 0!important}}
</style></head>
<body style="margin:0;padding:0;background:#f2f2f2">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#f2f2f2">${escape(opts.preheader)}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f2f2f2">
<tr><td align="center" style="padding:48px 0">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px">
<tr><td class="card pad" style="background:#ffffff;border-radius:24px;padding:48px;font-family:${font};color:#000000">${opts.card}</td></tr>
<tr><td class="foot" style="padding:24px 48px 0;font-family:${font};font-size:12px;line-height:1.5;color:${muted}">
<div style="font-weight:500">Eigen</div>
<div style="padding-top:8px">Antworten auf diese Mail kommen nicht an. Fragen an <a href="mailto:${contactEmail}" style="color:#4d4d4d;text-decoration:underline">${contactEmail}</a>.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:8px"><tr>
<td style="font-family:${font};font-size:12px;line-height:1.5"><a href="${site}/rechtliches#impressum" style="color:#4d4d4d;text-decoration:underline">Impressum</a>&nbsp;&nbsp;&nbsp;&nbsp;<a href="${site}/rechtliches#datenschutz" style="color:#4d4d4d;text-decoration:underline">Datenschutz</a></td>
${opts.leave ? `<td align="right" style="font-family:${font};font-size:12px;line-height:1.5"><a href="${escape(opts.leave)}" style="color:#4d4d4d;text-decoration:underline">Austragen</a></td>` : ''}
</tr></table>
</td></tr>
</table>
</td></tr></table>
</body></html>`;
}

/**
 * Logo, Titel mit Unterzeile im Akzent-Verlauf, wie im Entwurf (Abstand 32 px dazwischen). Ein Knopf steht
 * rechts neben dem Titel, oben bündig, wie „Mit Eigen starten“ bei den Plänen (SignUp.astro);
 * schmal (Handy) darunter.
 */
const head = (title: string, hint: string, action = '') => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle"><img src="cid:${logoAttachment.cid}" width="24" height="24" alt="" style="display:block;border:0"></td>
<td style="vertical-align:middle;padding-left:12px;font-size:20px;line-height:1.5;font-weight:600;color:#000">Eigen</td>
</tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px"><tr>
<td class="split" width="100%" style="vertical-align:top">
<h1 style="margin:0;font-size:28px;line-height:1.5;font-weight:400;color:#000">${escape(title)}</h1>
<div style="padding-top:8px"><span class="accent" style="font-size:16px;line-height:1.5;font-weight:500">${accentText(hint)}</span></div>
</td>${action ? `\n<td class="split side" style="vertical-align:top;padding-left:24px;white-space:nowrap">${action}</td>` : ''}
</tr></table>`;

/** Kasten „Interesse an“ mit dem Plan rechts. */
const interest = (plan: string) => fact('Interesse an', planLabel(plan));

/** Kasten mit einer Angabe: links grau, was es ist, rechts der Wert. */
const fact = (label: string, value: string) => `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:32px;background:#f2f2f2;border-radius:16px">
<tr><td style="padding:16px 20px;font-size:14px;line-height:1.5;color:${muted}">${escape(label)}</td>
<td align="right" style="padding:16px 20px;font-size:16px;line-height:1.5;font-weight:500;color:#000">${escape(value)}</td></tr></table>`;

/** Knopf wie „Registrieren“ auf der Website: schwarz, rund. */
const button = (href: string, label: string) => `
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="background:#000;border-radius:999px"><a href="${href}" style="display:inline-block;padding:12px 24px;font-family:${font};font-size:16px;line-height:1.5;font-weight:500;color:#ffffff;text-decoration:none;border-radius:999px">${escape(label)}</a></td>
</tr></table>`;

const rule = '<div style="margin-top:32px;height:1px;line-height:1px;font-size:1px;background:#e6e6e6">&nbsp;</div>';

/** Bestätigung (Double-Opt-in): erste und bis zum Start einzige Mail. again: Die Adresse war schon
 *  bestätigt und trägt sich noch einmal ein; dieselbe Mail, im Kleingedruckten ein Hinweis darauf.
 *  'plan': mit anderem Plan, der erst nach dem Klick gilt (plan ist dann der neue). */
export function waitlistConfirm(opts: {
	email: string;
	plan: string;
	confirm: string;
	leave: string;
	again?: 'same' | 'plan';
}) {
	const email = escape(opts.email);
	// Kleingedrucktes: Schon bestätigt, dann der Hinweis darauf (die sieben Tage gelten dann nicht).
	const fine =
		opts.again === 'plan'
			? 'Diese Adresse stand bereits auf der Warteliste. Der neue Plan gilt nach dem Klick auf den Knopf, bis dahin bleibt alles wie bisher. Nicht selbst eingetragen? Dann diese Mail einfach ignorieren.'
			: opts.again === 'same'
				? 'Diese Adresse stand bereits auf der Warteliste. Nicht selbst eingetragen? Dann diese Mail einfach ignorieren.'
				: 'Nicht selbst eingetragen? Dann diese Mail einfach ignorieren, ohne Bestätigung wird die Adresse nach sieben Tagen gelöscht.';
	const card = `${head('Fast geschafft', 'Nur noch ein Klick.', button(opts.confirm, 'Adresse bestätigen'))}
<div style="padding-top:32px;font-size:16px;line-height:1.5;color:#000">Vielen Dank für das Interesse an Eigen. Ein Klick auf den Knopf, und die Adresse <span style="font-weight:500">${email}</span> steht auf der Warteliste. Zum Start kommt eine Mail, vorher keine weiteren Nachrichten.</div>
${interest(opts.plan)}
${rule}
<div style="padding-top:32px;font-size:13px;line-height:1.5;color:${muted}">${escape(fine)}</div>`;

	const text = [
		'Fast geschafft',
		'',
		`Vielen Dank für das Interesse an Eigen. Ein Klick auf diesen Link, und die Adresse ${opts.email} steht auf der Warteliste:`,
		'',
		opts.confirm,
		'',
		`Interesse an: ${planLabel(opts.plan)}`,
		'',
		'Zum Start kommt eine Mail, vorher keine weiteren Nachrichten.',
		'',
		fine,
		'',
		'Eigen',
		noReply,
		`Von der Warteliste austragen: ${opts.leave}`,
		`Impressum: ${config.publicUrl}/rechtliches#impressum`,
		`Datenschutz: ${config.publicUrl}/rechtliches#datenschutz`,
	].join('\n');

	return {
		subject: 'Warteliste von Eigen: Adresse bestätigen',
		text,
		html: frame({ title: 'Adresse bestätigen', preheader: 'Ein Klick, dann steht die Adresse auf der Warteliste.', card, leave: opts.leave }),
		attachments: [logoAttachment],
	};
}

const paragraph = (text: string) => `<div style="padding-top:32px;font-size:16px;line-height:1.5;color:#000">${escape(text)}</div>`;
const small = (text: string) => `${rule}\n<div style="padding-top:32px;font-size:13px;line-height:1.5;color:${muted}">${escape(text)}</div>`;
const imprint = () => ['Eigen', noReply, `Impressum: ${config.publicUrl}/rechtliches#impressum`, `Datenschutz: ${config.publicUrl}/rechtliches#datenschutz`];

/** Server dazubuchen: Link zur Bestellung (booking.ts). */
export function bookingLink(opts: { link: string; machine: string; price: string }) {
	const intro = 'Für die Plattform ist ein weiterer Server vorgemerkt. Der Knopf führt zur Übersicht, erst dort wird bestellt.';
	const fine = 'Der Link gilt eine Stunde. Nicht selbst angefragt? Dann diese Mail einfach ignorieren, es wird nichts bestellt.';
	return {
		subject: 'Server für die Plattform: ansehen und bestellen',
		text: [intro.replace('Der Knopf', 'Dieser Link'), '', opts.link, '', `${opts.machine}: ${opts.price} im Monat, inkl. MwSt.`, '', fine, '', ...imprint()].join('\n'),
		html: frame({
			title: 'Server für die Plattform',
			preheader: `${opts.machine}: ${opts.price} im Monat.`,
			card: `${head('Mehr Platz für die Plattform', 'Nur noch ein Klick.', button(opts.link, 'Ansehen'))}\n${paragraph(intro)}\n${fact(opts.machine, `${opts.price} im Monat`)}\n${small(fine)}`,
		}),
		attachments: [logoAttachment],
	};
}

/** Server dazubuchen: Link zum Budget, bis zu dem die Plattform selbst bucht. */
export function budgetLink(opts: { link: string; budget: string }) {
	const intro = 'Für die Plattform ist ein Budget vorgemerkt. Bis dahin bucht sie selbst Server dazu, wenn es eng wird. Der Knopf führt zur Übersicht, erst dort wird es festgelegt.';
	const fine = 'Der Link gilt eine Stunde. Nicht selbst angefragt? Dann diese Mail einfach ignorieren, es wird nichts festgelegt.';
	return {
		subject: 'Budget für die Plattform: ansehen und festlegen',
		text: [intro.replace('Der Knopf', 'Dieser Link'), '', opts.link, '', `Budget: bis ${opts.budget} im Monat, inkl. MwSt.`, '', fine, '', ...imprint()].join('\n'),
		html: frame({
			title: 'Budget für die Plattform',
			preheader: `Bis ${opts.budget} im Monat.`,
			card: `${head('Die Plattform bucht selbst', 'Nur noch ein Klick.', button(opts.link, 'Ansehen'))}\n${paragraph(intro)}\n${fact('Budget', `bis ${opts.budget} im Monat`)}\n${small(fine)}`,
		}),
		attachments: [logoAttachment],
	};
}

/** Server dazubuchen: Bestätigung der Bestellung. */
export function bookingDone(opts: { company: string; machine: string; price: string; name: string; /** Gesetzt, wenn die Plattform selbst gebucht hat. */ budget?: string }) {
	const intro = opts.budget
		? `Der Platz in der Plattform von ${opts.company} wurde knapp, deshalb hat sie einen Server dazugebucht, im Budget von ${opts.budget} im Monat. In etwa zehn Minuten gehört er als ${opts.name} zur Plattform, zu tun ist nichts.`
		: `Der Server für ${opts.company} ist bestellt. In etwa zehn Minuten gehört er als ${opts.name} zur Plattform, zu tun ist nichts mehr.`;
	const fine = 'Berechnet wird auf den Tag, ab dem Moment, in dem er zur Plattform gehört. Kündigen geht jederzeit: den Server in der Console unter „Server“ zurückgeben, damit enden die Kosten. Preis inkl. MwSt.';
	return {
		subject: opts.budget ? `Die Plattform von ${opts.company} hat einen Server dazugebucht` : `Bestellt: ein weiterer Server für ${opts.company}`,
		text: [intro, '', `${opts.machine}: ${opts.price} im Monat`, '', fine, '', ...imprint()].join('\n'),
		html: frame({ title: 'Bestellt', preheader: intro, card: `${head('Bestellt', 'Der Rest geht von allein.')}\n${paragraph(intro)}\n${fact(opts.machine, `${opts.price} im Monat`)}\n${small(fine)}` }),
		attachments: [logoAttachment],
	};
}
