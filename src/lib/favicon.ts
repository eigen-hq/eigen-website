// Einzige Logo-Quelle: src/assets/logo-mark.svg. Favicons werden daraus erzeugt, damit ein
// Logo-Tausch nur diese eine Datei betrifft. Immer ohne Hintergrund, nur das Zeichen.
import mark from '../assets/logo-mark.svg?raw';

/** Logo als Favicon-SVG: feste Farbe oder (ohne Angabe) Schwarz/Weiß nach Browser-Theme. */
export function faviconSvg(fill?: string): Response {
	const style = fill ? `svg{fill:${fill}}` : 'svg{fill:#000}@media (prefers-color-scheme:dark){svg{fill:#fff}}';
	const svg = mark.replace(/\sfill="[^"]*"/g, '').replace(/<svg([^>]*)>/, `<svg$1><style>${style}</style>`);
	return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
}
