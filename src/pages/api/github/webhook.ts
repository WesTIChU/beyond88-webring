import type { APIRoute } from 'astro';
import { ensureSchema } from '../../../lib/db';
import { syncDirectoryMembers } from '../../../lib/directory-sync';
import { pullRequestFiles, slugify } from '../../../lib/github';

export const prerender = false;

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function validSignature(body: string, signature: string | null, secret: string) {
  if (!signature?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const expected = `sha256=${hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))}`;
  if (expected.length !== signature.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) {
    difference |= expected.charCodeAt(index) ^ signature.charCodeAt(index);
  }
  return difference === 0;
}

export const POST: APIRoute = async ({ request, locals }) => {
  const runtimeEnv = locals.runtime?.env as Record<string, string | undefined> | undefined;
  const secret = runtimeEnv?.GITHUB_WEBHOOK_SECRET;
  if (!secret) return json({ ok: false, error: 'Webhook is not configured.' }, 503);

  const body = await request.text();
  if (!await validSignature(body, request.headers.get('x-hub-signature-256'), secret)) {
    return json({ ok: false, error: 'Invalid signature.' }, 401);
  }
  let payload: any;
  try { payload = JSON.parse(body); } catch { return json({ ok: false, error: 'Invalid payload.' }, 400); }

  const repository = runtimeEnv.GITHUB_REPOSITORY || 'WesTIChU/beyond88-webring';
  if (payload.repository?.full_name !== repository) return json({ ok: false, error: 'Unknown repository.' }, 403);
  const event = request.headers.get('x-github-event');
  if (event === 'push') {
    const baseBranch = runtimeEnv.GITHUB_BRANCH || 'main';
    if (payload.ref !== `refs/heads/${baseBranch}`) return json({ ok: true, ignored: true });
    const db = locals.runtime?.env?.DB;
    if (!db) return json({ ok: false, error: 'Database is not connected.' }, 503);
    try {
      const result = await syncDirectoryMembers(db, runtimeEnv);
      return json({ ok: true, ...result });
    } catch {
      return json({ ok: false, error: 'Directory synchronization failed.' }, 502);
    }
  }
  if (event !== 'pull_request') return json({ ok: true, ignored: true });
  if (payload.action !== 'closed') return json({ ok: true, ignored: true });

  const pullRequest = payload.pull_request;
  const number = Number(pullRequest?.number);
  const baseBranch = runtimeEnv.GITHUB_BRANCH || 'main';
  if (!Number.isInteger(number) || pullRequest?.base?.ref !== baseBranch) {
    return json({ ok: false, error: 'Invalid pull request.' }, 400);
  }

  const db = locals.runtime?.env?.DB;
  if (!db) return json({ ok: false, error: 'Database is not connected.' }, 503);
  await ensureSchema(db);
  const submission = await db.prepare(
    `SELECT id, name, branch_name, status, removal_branch_name, removal_pull_request_number,
      verification_status
      FROM submissions
      WHERE pull_request_number = ? OR removal_pull_request_number = ?
      LIMIT 1`
  ).bind(number, number).first<{
    id: number;
    name: string;
    branch_name: string;
    status: string;
    removal_branch_name: string | null;
    removal_pull_request_number: number | null;
    verification_status: string;
  }>();
  if (!submission) return json({ ok: true, ignored: true });
  const removal = submission.removal_pull_request_number === number;
  const expectedBranch = removal ? submission.removal_branch_name : submission.branch_name;
  if (!removal && submission.status !== 'pending') return json({ ok: true, ignored: true });
  if (removal && submission.status !== 'approved') return json({ ok: true, ignored: true });
  if (pullRequest.head?.ref !== expectedBranch) {
    return json({ ok: false, error: 'Pull request branch does not match the submission.' }, 400);
  }

  const token = runtimeEnv.GITHUB_TOKEN;
  if (!token) return json({ ok: false, error: 'GitHub integration is not configured.' }, 503);
  const files = await pullRequestFiles(token, repository, number);
  const expectedFile = `directory/${slugify(submission.name)}.yaml`;
  const file = files.find((item) => item.filename === expectedFile);
  if (removal) {
    if (pullRequest.merged === true && file?.status !== 'removed') {
      return json({ ok: false, error: 'Merged removal pull request did not remove the expected member file.' }, 400);
    }
    if (pullRequest.merged === true) {
      await db.prepare(
        'UPDATE submissions SET status = ?, verification_status = ?, reviewed_at = ?, email = ? WHERE id = ?'
      ).bind('removed', 'inactive', new Date().toISOString(), '', submission.id).run();
      return json({ ok: true, status: 'removed' });
    }
    return json({ ok: true, status: 'retained' });
  }

  let status = 'rejected';
  if (pullRequest.merged === true) {
    if (!file || file.status === 'removed') {
      return json({ ok: false, error: 'Merged pull request does not contain the expected member file.' }, 400);
    }
    status = 'approved';
  }

  await db.prepare(
    'UPDATE submissions SET status = ?, member_slug = ?, reviewed_at = ?, email = ? WHERE id = ?'
  ).bind(status, status === 'approved' ? slugify(submission.name) : null, new Date().toISOString(), '', submission.id).run();
  return json({ ok: true, status });
};
