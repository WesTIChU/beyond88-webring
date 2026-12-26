import type { APIRoute } from 'astro';
import { badge, car, title as titleImage } from '../../../lib/assets';
import { widgetCarData } from '../../../lib/widget-car-data';

export const prerender = false;

const assets: Record<string, string> = {
  car,
  'widget-car': widgetCarData,
  badge,
  title: titleImage
};

export const GET: APIRoute = ({ params }) => {
  const source = assets[params.name || ''];
  if (!source) return new Response('Not found', { status: 404 });
  const encoded = source.split(',')[1] || '';
  const binary = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  const contentType = source.startsWith('data:image/png') ? 'image/png' : 'image/webp';
  return new Response(binary, {
    headers: {
      'content-type': contentType,
      'access-control-allow-origin': '*',
      'cache-control': 'public, max-age=86400'
    }
  });
};
