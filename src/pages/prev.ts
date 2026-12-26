import type { APIRoute } from 'astro';
import { approvedMembers, dailyOrder, fallbackMembers, normaliseOrigin, redirectToMember, requestedSite } from '../lib/members';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals }) => {
  const approved = await approvedMembers(locals);
  const members = dailyOrder(approved.length ? approved : fallbackMembers());
  const current = requestedSite(request);
  const index = members.findIndex((member) => normaliseOrigin(member.url) === current);
  const previous = members[index < 0 ? members.length - 1 : (index - 1 + members.length) % members.length];
  return redirectToMember(previous);
};
