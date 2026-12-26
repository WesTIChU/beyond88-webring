import type { APIRoute } from 'astro';
const pages = ['', 'members/', 'join/', 'rules/', 'widgets/', 'about/', 'contact/', 'sitemap/', 'terms/', 'privacy/'];
export const GET: APIRoute = () => {
  const urls = pages.map((page) => '<url><loc>https://webring.beyond88.net/' + page + '</loc></url>').join('');
  return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + urls + '</urlset>', { headers: { 'content-type': 'application/xml; charset=utf-8' } });
};
