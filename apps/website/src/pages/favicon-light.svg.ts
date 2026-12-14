import type { APIRoute } from 'astro';
import { faviconSvg } from '@eigen/brand/favicon';

// Helles Theme: schwarzes Zeichen (Safari wertet @media im Favicon nicht aus, s. Base.astro).
export const GET: APIRoute = () => faviconSvg('#000');
