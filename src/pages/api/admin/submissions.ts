import type { APIRoute } from 'astro';
import { ensureSchema } from '../../../lib/db';

export const prerender = false;

type Submission = {
  id: number;
  name: string;
  url: string;
  description: string;
  email: string;
  status: string;
  created_at: string;
};

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });

const env = (locals: App.Locals) => locals.runtime?.env as Record<string, string | undefined> | undefined;

function authorised(request: Request, locals: App.Locals) {
  const expected = env(locals)?.ADMIN_TOKEN;
  const supplied = request.headers.get('x-admin-token') || new URL(request.url).searchParams.get('token');
  return Boolean(expected && supplied && supplied === expected);
}

function slugify(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'member';
}

function yaml(value: string) {
  return JSON.stringify(value);
}

function memberYaml(submission: Submission) {
  return [
    `name: ${yaml(submission.name)}`,
    `url: ${yaml(submission.url)}`,
    `description: ${yaml(submission.description)}`,
    ''
  ].join('\n');
}

async function publishToGitHub(submission: Submission, runtimeEnv: Record<string, string | undefined>) {
  const token = runtimeEnv.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not configured.');
  const repository = runtimeEnv.GITHUB_REPOSITORY || 'WesTIChU/beyond88-webring';
  const branch = runtimeEnv.GITHUB_BRANCH || 'main';
  const path = `directory/${slugify(submission.name)}.yaml`;
  const response = await fetch(`https://api.github.com/repos/${repository}/contents/${path}`, {
    method: 'PUT',
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'user-agent': 'Beyond-88-Webring',
      'content-type': 'application/json'
    },
    body: JSON.stringify({
      message: `Add ${submission.name} to the Beyond 88 Webring`,
      content: btoa(unescape(encodeURIComponent(memberYaml(submission)))),
      branch
    })
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`GitHub returned ${response.status}: ${detail.slice(0, 300)}`);
  }
  return { repository, path, branch };
}

export const GET: APIRoute = async ({ request, locals }) => {
  if (!authorised(request, locals)) return json({ ok: false, error: 'Not authorised.' }, 401);
  const db = locals.runtime?.env?.DB;
  if (!db) return json({ ok: false, error: 'Database is not connected.' }, 503);
  await ensureSchema(db);
  const rows = await db.prepare(
    'SELECT id, name, url, description, email, status, created_at FROM submissions WHERE status = ? ORDER BY created_at ASC'
  ).bind('pending').all<Submission>();
  return json({ ok: true, submissions: rows.results || [] });
};

export const POST: APIRoute = async ({ request, locals }) => {
  if (!authorised(request, locals)) return json({ ok: false, error: 'Not authorised.' }, 401);
  const db = locals.runtime?.env?.DB;
  const runtimeEnv = env(locals);
  if (!db || !runtimeEnv) return json({ ok: false, error: 'Database is not connected.' }, 503);
  await ensureSchema(db);

  let body: { id?: number; action?: string };
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Invalid request.' }, 400); }
  const id = Number(body.id);
  if (!Number.isInteger(id) || !['approve', 'reject'].includes(body.action || '')) {
    return json({ ok: false, error: 'Choose a valid submission and action.' }, 400);
  }

  const result = await db.prepare(
    'SELECT id, name, url, description, email, status, created_at FROM submissions WHERE id = ? LIMIT 1'
  ).bind(id).first<Submission>();
  if (!result) return json({ ok: false, error: 'Submission not found.' }, 404);
  if (result.status !== 'pending') return json({ ok: false, error: 'This submission has already been reviewed.' }, 409);

  if (body.action === 'approve') {
    let published;
    try { published = await publishToGitHub(result, runtimeEnv); }
    catch (error) { return json({ ok: false, error: error instanceof Error ? error.message : 'Could not publish to GitHub.' }, 502); }
    await db.prepare('UPDATE submissions SET status = ?, reviewed_at = ? WHERE id = ?')
      .bind('approved', new Date().toISOString(), id).run();
    return json({ ok: true, status: 'approved', published });
  }

  await db.prepare('UPDATE submissions SET status = ?, reviewed_at = ? WHERE id = ?')
    .bind('rejected', new Date().toISOString(), id).run();
  return json({ ok: true, status: 'rejected' });
};
