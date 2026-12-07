import type { APIRoute } from 'astro';
// Einzige Logo-Quelle: src/assets/logo-mark.svg. Favicon wird daraus erzeugt, damit ein
// Logo-Tausch nur diese eine Datei betrifft. Farbe folgt hellem/dunklem Browser-Theme.
import mark from '../assets/logo-mark.svg?raw';

export const GET: APIRoute = () => {
	const svg = mark
		.replace(/\sfill="[^"]*"/g, '')
		.replace(/<svg([^>]*)>/, '<svg$1><style>svg{fill:#000}@media (prefers-color-scheme:dark){svg{fill:#fff}}</style>');
	return new Response(svg, { headers: { 'Content-Type': 'image/svg+xml' } });
};
