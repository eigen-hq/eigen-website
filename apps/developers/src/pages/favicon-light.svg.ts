import type { APIRoute } from 'astro';
import { faviconSvg } from '@eigen/brand/favicon';

// Helles Browser-Theme: schwarzes Zeichen (wie auf der Website).
export const GET: APIRoute = () => faviconSvg('#000');
