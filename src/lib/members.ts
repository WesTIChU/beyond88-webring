import { ensureSchema } from './db';

export type Member = {
  name: string;
  url: string;
  description: string;
};

const fallbackMember: Member = {
  name: 'Beyond 88',
  url: 'https://beyond88.net',
  description: "Paul's personal site about retro tech, memories, films, games and the independent web."
};

export async function approvedMembers(locals: App.Locals): Promise<Member[]> {
  const db = locals.runtime?.env?.DB;
  if (!db) return [];
  await ensureSchema(db);
  const result = await db
    .prepare('SELECT name, url, description FROM submissions WHERE status = ? ORDER BY created_at ASC')
    .bind('approved')
    .all<Member>();
  return (result.results || []).filter((member) => /^https?:\/\/[^\s]+$/i.test(member.url));
}

export function fallbackMembers(): Member[] {
  return [fallbackMember];
}

export function normaliseOrigin(value: string | null | undefined) {
  try {
    return new URL(value || '').origin.replace(/\/$/, '');
  } catch {
    return '';
  }
}

export function requestedSite(request: Request) {
  const url = new URL(request.url);
  return normaliseOrigin(url.searchParams.get('site')) || normaliseOrigin(request.headers.get('referer'));
}

export function redirectToMember(member: Member) {
  return Response.redirect(member.url, 302);
}
