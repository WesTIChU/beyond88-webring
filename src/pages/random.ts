import type { APIRoute } from 'astro';
import { approvedMembers, fallbackMembers, normaliseOrigin, redirectToMember, requestedSite } from '../lib/members';

export const prerender = false;

export const GET: APIRoute = async ({ request, locals }) => {
  const approved = await approvedMembers(locals);
  const members = approved.length ? approved : fallbackMembers();
  const current = requestedSite(request);
  const choices = members.length > 1
    ? members.filter((member) => normaliseOrigin(member.url) !== current)
    : members;
  const member = choices[Math.floor(Math.random() * choices.length)] || members[0];
  return redirectToMember(member);
};
