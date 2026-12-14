import type { APIRoute } from 'astro';
import { faviconSvg } from '@eigen/brand/favicon';

// Dunkles Theme: weißes Zeichen (sonst legt Safari eine helle Platte hinter das schwarze).
export const GET: APIRoute = () => faviconSvg('#fff');
