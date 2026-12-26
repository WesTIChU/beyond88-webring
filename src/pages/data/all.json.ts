import type { APIRoute } from 'astro';
import { ensureSchema } from '../../lib/db';
import { dailyOrder } from '../../lib/members';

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
    ? (await db.prepare(`SELECT name, url, description
      FROM submissions
      WHERE status = ? AND (verification_status IS NULL OR verification_status != ?)
      ORDER BY created_at ASC`).bind('approved', 'inactive').all()).results
    : [];
  const websites = dailyOrder(rows?.length ? rows : [fallback]);
  return new Response(JSON.stringify({ websites }), {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      // The order changes at London midnight; do not serve yesterday's order
      // from an edge cache after the timezone boundary.
      'cache-control': 'no-store'
    }
  });
};
