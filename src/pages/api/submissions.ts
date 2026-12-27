import type { APIRoute } from 'astro';
import { ensureSchema } from '../../lib/db';
import { createSubmissionPullRequest, slugify } from '../../lib/github';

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

  if (!name || !url || !description) {
    return json({ ok: false, error: 'Please complete the required fields.' }, 400);
  }
  if (!/^https?:\/\/[^\s]+$/i.test(url)) {
    return json({ ok: false, error: 'Please enter a complete website address starting with http:// or https://.' }, 400);
  }
  if (name.length > 100 || description.length > 500 || url.length > 500) {
    return json({ ok: false, error: 'One of the fields is too long.' }, 400);
  }

  const db = locals.runtime?.env?.DB;
  if (!db) {
    return json({ ok: false, error: 'The submission desk is not connected yet. Please try again when membership opens.' }, 503);
  }

  await ensureSchema(db);

  const inserted = await db.prepare(
    'INSERT INTO submissions (name, url, description, email, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  // The legacy D1 column is NOT NULL, so an omitted optional email is stored
  // as an empty private value for compatibility with existing databases.
  ).bind(name, url, description, '', 'pending', new Date().toISOString()).run();

  const id = Number(inserted.meta.last_row_id);
  const runtimeEnv = locals.runtime?.env as Record<string, string | undefined> | undefined;
  if (!runtimeEnv) return json({ ok: false, error: 'The submission service is not configured yet.' }, 503);

  let pullRequest;
  try {
    pullRequest = await createSubmissionPullRequest({ id, name, url, description }, runtimeEnv);
  } catch (error) {
    // Keep credentials and GitHub response bodies out of the client response,
    // while retaining the status code needed to diagnose deployment config.
    console.error('GitHub submission handoff failed', error);
    const githubStatus = error instanceof Error
      ? error.message.match(/GitHub returned (\d{3})/)?.[1]
      : undefined;
    return json({
      ok: false,
      error: githubStatus
        ? `The review service rejected the submission (GitHub ${githubStatus}).`
        : 'The submission could not be sent for review. Please try again later.'
    }, 502);
  }

  await db.prepare(
    'UPDATE submissions SET branch_name = ?, member_slug = ?, pull_request_number = ?, pull_request_url = ? WHERE id = ?'
  ).bind(pullRequest.branch, slugify(name), pullRequest.number, pullRequest.url, id).run();

  return json({ ok: true, review_url: pullRequest.url });
};
