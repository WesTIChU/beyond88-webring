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
    .prepare(`SELECT name, url, description
      FROM submissions
      WHERE status = ? AND (verification_status IS NULL OR verification_status != ?)
      ORDER BY created_at ASC`)
    .bind('approved', 'inactive')
    .all<Member>();
  return (result.results || []).filter((member) => /^https?:\/\/[^\s]+$/i.test(member.url));
}

export function londonDateKey(date: Date | number = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(date));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function seededValue(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function dailyOrder(members: Member[], dateKey = londonDateKey()) {
  return members
    .map((member, index) => ({
      member,
      index,
      value: seededValue(`${dateKey}|${member.url}|${member.name}`)
    }))
    .sort((a, b) => a.value - b.value || a.index - b.index)
    .map(({ member }) => member);
}

export function orderedMembers(members: Member[], dateKey = londonDateKey()) {
  return dailyOrder(members, dateKey);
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
