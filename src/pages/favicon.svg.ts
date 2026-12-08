import type { APIRoute } from 'astro';
import { faviconSvg } from '../lib/favicon';

// Farbe folgt dem Theme im SVG selbst (Chrome, Firefox).
export const GET: APIRoute = () => faviconSvg();
