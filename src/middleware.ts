import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const requestUrl = new URL(context.request.url);
  const acceptsHtml = context.request.headers.get('accept')?.includes('text/html');
  const hasSeen = /(?:^|;\s*)b88_seen=1(?:;|$)/.test(context.request.headers.get('cookie') || '');

  if (!hasSeen && acceptsHtml && !requestUrl.pathname.startsWith('/api/')) {
    const headers = new Headers(response.headers);
    const secure = requestUrl.protocol === 'https:' ? '; Secure' : '';
    headers.append('Set-Cookie', `b88_seen=1; Path=/; HttpOnly; SameSite=Lax${secure}`);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
  return response;
});
