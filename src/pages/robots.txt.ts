import type { APIRoute } from 'astro';
export const GET: APIRoute = () => new Response('User-agent: *\nAllow: /\nSitemap: https://webring.beyond88.net/sitemap.xml\n', { headers: { 'content-type': 'text/plain; charset=utf-8' } });
