import type { APIRoute } from 'astro';
import { faviconSvg } from '@eigen/brand/favicon';

// Farbe folgt dem Theme im SVG selbst (Chrome, Firefox).
export const GET: APIRoute = () => faviconSvg();
