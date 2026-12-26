import { ensureSchema } from './db';
import { directoryMembers, type GitHubEnvironment } from './github';

export async function syncDirectoryMembers(db: D1Database, runtimeEnv: GitHubEnvironment) {
  const token = runtimeEnv.GITHUB_TOKEN;
  if (!token) throw new Error('GITHUB_TOKEN is not configured.');
  const repository = runtimeEnv.GITHUB_REPOSITORY || 'WesTIChU/beyond88-webring';
  const branch = runtimeEnv.GITHUB_BRANCH || 'main';
  const members = await directoryMembers(token, repository, branch);
  await ensureSchema(db);

  const existing = await db.prepare(`
    SELECT id, member_slug, name, url, status
    FROM submissions
    WHERE member_slug IS NOT NULL OR status IN ('approved', 'removed')
  `).all<{ id: number; member_slug: string | null; name: string; url: string; status: string }>();
  const rows = existing.results || [];
  const matched = new Set<number>();
  const syncedAt = new Date().toISOString();

  for (const member of members) {
    const row = rows.find((candidate) =>
      candidate.member_slug === member.slug || candidate.url === member.url
    );
    if (row) {
      matched.add(row.id);
      await db.prepare(`
        UPDATE submissions
        SET member_slug = ?, name = ?, url = ?, description = ?, status = 'approved',
          verification_status = CASE WHEN status = 'removed' THEN 'active' ELSE verification_status END
        WHERE id = ?
      `).bind(member.slug, member.name, member.url, member.description, row.id).run();
    } else {
      await db.prepare(`
        INSERT INTO submissions
          (name, url, description, email, status, created_at, reviewed_at, member_slug)
        VALUES (?, ?, ?, '', 'approved', ?, ?, ?)
      `).bind(member.name, member.url, member.description, syncedAt, syncedAt, member.slug).run();
    }
  }

  const knownSlugs = new Set(members.map((member) => member.slug));
  for (const row of rows) {
    if (row.member_slug && !knownSlugs.has(row.member_slug) && !matched.has(row.id)) {
      await db.prepare(`
        UPDATE submissions
        SET status = 'removed', verification_status = 'inactive', reviewed_at = ?
        WHERE id = ?
      `).bind(syncedAt, row.id).run();
    }
  }
  return { synced: members.length };
}
