// Beim Bauen eingebettet (bun build), im Image liegt nur server.js.
import { at, language, say } from './language';
import logoSvg from '../../../packages/brand/logo-mark.svg' with { type: 'text' };

export const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Kleine Seite, ohne Skript: Buchen (booking.ts), und die Links der Warteliste, solange die Datenbank fehlt, im Stil der Mail: graue
 *  Fläche, weiße Karte mit Logo, Titel und grauer Unterzeile (mails.ts, Figma „Warteliste / Mail“). */
export function page(title: string, hint: string, text: string, status = 200, action = '') {
	return new Response(
		`<!doctype html><html lang="${language()}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escape(title)} | Eigen</title><link rel="icon" href="/favicon.svg?v=2">
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f2f2f2;color:#000;
font:1rem/1.5 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased}
main{width:100%;max-width:37.5rem;background:#fff;border-radius:24px;padding:48px;animation:in .5s cubic-bezier(.2,.7,.2,1) both}
@keyframes in{from{opacity:0;transform:translateY(8px)}}
.logo{display:flex;align-items:center;gap:.75rem;font-size:1.25rem;font-weight:600;color:#000;text-decoration:none}
.logo svg{width:1.5rem;height:1.5rem}
h1{margin:32px 0 0;font-size:1.75rem;font-weight:400;line-height:1.5;overflow-wrap:break-word}
.hint{margin:8px 0 0;color:#666}
.text{margin:32px 0 0}
form{margin:32px 0 0}
button{font:inherit;font-weight:500;padding:12px 24px;border:0;border-radius:999px;background:#000;color:#fff;cursor:pointer;transition:opacity .2s}
button:hover{opacity:.85}
fieldset{margin:32px 0 0;padding:0;border:0;display:grid;gap:8px}
.size{position:relative;display:grid;grid-template-columns:1fr auto;gap:0 16px;padding:16px 20px;border-radius:16px;background:#f2f2f2;cursor:pointer}
.size b{font-weight:500}.size span{color:#666;font-size:.875rem}.size b+b,.size span+span{text-align:right;font-variant-numeric:tabular-nums}
.size input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.size:has(input:checked){background:#000;color:#fff}.size:has(input:checked) span{color:#c4c4c4}
.size:has(input:focus-visible),button:focus-visible,.field:focus-visible,a:focus-visible,summary:focus-visible{outline:2px solid #000;outline-offset:2px}
details{margin:8px 0 0}summary{padding:8px 0;font-size:.875rem;color:#666;cursor:pointer}details[open] summary{margin-bottom:4px}details .size+.size{margin-top:8px}
.field{display:block;width:100%;margin:8px 0 16px;padding:12px 20px;border:1px solid rgb(0 0 0/.45);border-radius:999px;background:#f2f2f2;font:inherit;color:#000}
.field::placeholder{color:#666;opacity:1}
.field[aria-invalid]{border-color:#b3142a}.wrong{margin:-8px 0 16px;color:#b3142a;font-size:.875rem}
.fine{margin:16px 0 0;font-size:.8125rem;color:#666}.fine a{color:#000}
.facts{margin:32px 0 0;padding:8px 20px;border-radius:16px;background:#f2f2f2}
.facts div{display:flex;justify-content:space-between;gap:16px;padding:8px 0}.facts dt{color:#666}.facts dd{margin:0;text-align:right;font-weight:500}
.go{display:inline-block;margin:32px 0 0;padding:12px 24px;border-radius:999px;background:#000;color:#fff;text-decoration:none;font-weight:500}
.quiet{background:#f2f2f2;color:#000}
.back{margin-top:32px;font-size:.8125rem;color:#666}
.back a{color:#000;font-weight:500}
@media (max-width:620px){body{padding:0;place-items:stretch}main{border-radius:0;padding:32px 24px}}
@media (prefers-reduced-motion:reduce){main{animation:none}button{transition:none}}
@media (forced-colors:active){.size,button,.go{border:1px solid}.size:has(input:checked){outline:3px solid Highlight}}
</style></head>
<body><main><a class="logo" href="${at('/')}" aria-label="${say('Eigen – Startseite', 'Eigen – Home')}">${logoSvg}<span>Eigen</span></a>
<h1>${escape(title)}</h1><p class="hint">${escape(hint)}</p>${text && `<p class="text">${escape(text)}</p>`}${action}
<p class="back"><a href="${at('/')}">${say('Zur Startseite', 'To the home page')}</a></p></main></body></html>`,
		{ status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex' } },
	);
}

/** Eine Adresse, die es nicht gibt. Nur wer eine Seite sehen will, bekommt eine; Bilder und Skripte reicht ein Wort. */
export const notFound = (req: Request) =>
	req.headers.get('Accept')?.includes('text/html')
		? page(say('Diese Seite gibt es nicht', 'This page doesn’t exist'), say('Vielleicht ist sie umgezogen.', 'It may have moved.'), say('In der Adresse steckt ein Tippfehler, oder der Link ist älter als die Seite. Von der Startseite geht es zu allem anderen.', 'There is a typo in the address, or the link is older than the page. The home page takes you to everything else.'), 404)
		: new Response(say('Nicht gefunden', 'Not found'), { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });

export const broken = () => page(say('Das hat nicht geklappt', 'That didn’t work'), say('Der Fehler liegt bei uns.', 'The problem is on our side.'), say('Bitte in ein paar Minuten noch einmal versuchen.', 'Try again in a few minutes.'), 500);
