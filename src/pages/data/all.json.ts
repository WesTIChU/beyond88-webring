import type { APIRoute } from 'astro';
import { ensureSchema } from '../../lib/db';

export const prerender = false;

const fallback = {
  name: 'Beyond88',
  url: 'https://beyond88.net',
  description: "Paul's personal site about retro tech, memories, films, games and the independent web."
};

export const GET: APIRoute = async ({ locals }) => {
  const db = locals.runtime?.env?.DB;
  if (db) await ensureSchema(db);
  const rows = db
    ? (await db.prepare('SELECT name, url, description FROM submissions WHERE status = ? ORDER BY created_at ASC').bind('approved').all()).results
    : [];
  const websites = rows?.length ? rows : [fallback];
  return new Response(JSON.stringify({ websites }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': 'public, max-age=300'
    }
  });
};
