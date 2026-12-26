import type { APIRoute } from 'astro';
import { ensureSchema, visitorCounterColumn } from '../../lib/db';

export const prerender = false;

export const GET: APIRoute = async ({ locals }) => {
  const db = locals.runtime?.env?.DB;
  if (!db) {
    return new Response(JSON.stringify({ count: 0 }), {
      status: 503,
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
    });
  }

  await ensureSchema(db);
  const counterColumn = await visitorCounterColumn(db);
  const row = await db.prepare(`SELECT ${counterColumn} AS total FROM visitor_counter WHERE id = 1`).first<{ total: number }>();
  return new Response(JSON.stringify({ count: Number(row?.total || 0) }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });
};
