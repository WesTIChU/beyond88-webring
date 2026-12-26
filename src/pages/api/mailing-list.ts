import type { APIRoute } from 'astro';
import { ensureSchema } from '../../lib/db';
export const prerender = false;
export const POST: APIRoute = async ({ request, locals }) => {
  const email = String((await request.formData()).get('email') || '').trim();
  if (! /^\S+@\S+\.\S+$/.test(email)) return new Response(JSON.stringify({ ok: false, error: 'Please enter a valid email.' }), { status: 400, headers: { 'content-type': 'application/json' } });
  const db = locals.runtime?.env?.DB;
  if (!db) return new Response(JSON.stringify({ ok: false, error: 'Mailing list is not connected yet.' }), { status: 503, headers: { 'content-type': 'application/json' } });
  await ensureSchema(db);
  await db.prepare('INSERT OR IGNORE INTO mailing_list (email, created_at) VALUES (?, ?)').bind(email, new Date().toISOString()).run();
  return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json' } });
};
