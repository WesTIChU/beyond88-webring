import type { APIRoute } from 'astro';
import { ensureSchema } from '../../lib/db';

export const prerender = false;

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' }
  });

export const POST: APIRoute = async ({ request, locals }) => {
  const form = await request.formData();
  const honeypot = String(form.get('website_confirm') || '');
  if (honeypot) return json({ ok: true });

  const name = String(form.get('name') || '').trim();
  const url = String(form.get('url') || '').trim();
  const description = String(form.get('description') || '').trim();
  const email = String(form.get('email') || '').trim();

  if (!name || !url || !description) {
    return json({ ok: false, error: 'Please complete the required fields.' }, 400);
  }
  if (!/^https?:\/\/[^\s]+$/i.test(url)) {
    return json({ ok: false, error: 'Please enter a complete website address starting with http:// or https://.' }, 400);
  }
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {
    return json({ ok: false, error: 'Please enter a valid email address.' }, 400);
  }
  if (name.length > 100 || description.length > 500 || url.length > 500 || email.length > 254) {
    return json({ ok: false, error: 'One of the fields is too long.' }, 400);
  }

  const db = locals.runtime?.env?.DB;
  if (!db) {
    return json({ ok: false, error: 'The submission desk is not connected yet. Please try again when membership opens.' }, 503);
  }

  await ensureSchema(db);

  await db.prepare(
    'INSERT INTO submissions (name, url, description, email, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  // The legacy D1 column is NOT NULL, so an omitted optional email is stored
  // as an empty private value for compatibility with existing databases.
  ).bind(name, url, description, email, 'pending', new Date().toISOString()).run();

  return json({ ok: true });
};
