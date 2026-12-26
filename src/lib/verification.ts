import { createRemovalPullRequest, slugify } from './github';

const gracePeriodMs = 14 * 24 * 60 * 60 * 1000;
const requestTimeoutMs = 12_000;
const widgetPattern = /https:\/\/webring\.beyond88\.net\/widget\.js(?:\?[^"'<> \t\r\n]*)?/i;

export type VerificationEnvironment = Record<string, string | undefined>;

export type VerificationMember = {
  id: number;
  name: string;
  url: string;
  created_at: string;
  last_successful_check: string | null;
  consecutive_failures: number;
  removal_pull_request_number: number | null;
  verification_error: string | null;
};

export function widgetIsPresent(html: string) {
  return widgetPattern.test(html);
}

export function verificationStatus(
  member: Pick<VerificationMember, 'created_at' | 'last_successful_check' | 'consecutive_failures'>,
  now: Date
) {
  if (member.consecutive_failures <= 1) return 'active';
  const lastSuccess = member.last_successful_check || member.created_at;
  const expired = now.getTime() - new Date(lastSuccess).getTime() >= gracePeriodMs;
  if (expired) return 'inactive';
  return 'warning';
}

export async function checkWebsite(url: string, fetcher: typeof fetch = fetch) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    const response = await fetcher(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1',
        'user-agent': 'Beyond-88-Webring-Verifier/1.0'
      }
    });
    const finalUrl = new URL(response.url || url);
    if (!/^https?:$/.test(finalUrl.protocol)) {
      return { ok: false, error: 'The final URL did not use HTTP or HTTPS.' };
    }
    if (!response.ok) {
      return { ok: false, error: `The site returned HTTP ${response.status}.` };
    }
    const html = (await response.text()).slice(0, 2_000_000);
    if (!widgetIsPresent(html)) {
      return { ok: false, error: 'The Beyond 88 widget script was not found in the returned HTML.' };
    }
    return { ok: true as const };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error && error.name === 'AbortError'
        ? 'The site check timed out.'
        : 'The site could not be reached.'
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function verifyApprovedMembers(
  db: D1Database,
  runtimeEnv: VerificationEnvironment,
  now = new Date(),
  fetcher: typeof fetch = fetch
) {
  const rows = await db.prepare(`
    SELECT id, name, url, created_at, last_successful_check, consecutive_failures,
      removal_pull_request_number, verification_error
    FROM submissions
    WHERE status = 'approved'
  `).all<VerificationMember>();
  const results: Array<{ id: number; status: string; ok: boolean }> = [];

  for (const member of rows.results || []) {
    const checkedAt = now.toISOString();
    const check = await checkWebsite(member.url, fetcher);
    if (check.ok) {
      await db.prepare(`
        UPDATE submissions
        SET last_successful_check = ?, consecutive_failures = 0,
          verification_status = 'active', verification_error = ?
        WHERE id = ?
      `).bind(checkedAt, null, member.id).run();
      results.push({ id: member.id, status: 'active', ok: true });
      continue;
    }

    const failures = Number(member.consecutive_failures || 0) + 1;
    const status = verificationStatus({
      created_at: member.created_at,
      last_successful_check: member.last_successful_check,
      consecutive_failures: failures
    }, now);
    let removal: { branch: string; number: number; url: string } | null = null;
    if (status === 'inactive' && !member.removal_pull_request_number) {
      try {
        removal = await createRemovalPullRequest({
          id: member.id,
          name: member.name,
          filePath: `directory/${slugify(member.name)}.yaml`,
          lastSuccessfulCheck: member.last_successful_check,
          lastFailedCheck: checkedAt,
          consecutiveFailures: failures,
          verificationError: check.error
        }, runtimeEnv);
      } catch {
        // The member remains inactive; the next hourly run can retry the removal PR.
      }
    }

    await db.prepare(`
      UPDATE submissions
      SET last_failed_check = ?, consecutive_failures = ?,
        verification_status = ?, verification_error = ?,
        removal_branch_name = COALESCE(?, removal_branch_name),
        removal_pull_request_number = COALESCE(?, removal_pull_request_number),
        removal_pull_request_url = COALESCE(?, removal_pull_request_url)
      WHERE id = ?
    `).bind(
      checkedAt,
      failures,
      status,
      check.error,
      removal?.branch || null,
      removal?.number || null,
      removal?.url || null,
      member.id
    ).run();
    results.push({ id: member.id, status, ok: false });
  }
  return results;
}
