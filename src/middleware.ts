import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();
  const requestUrl = new URL(context.request.url);
  const acceptsHtml = context.request.headers.get('accept')?.includes('text/html');
  const hasSeen = /(?:^|;\s*)b88_seen=1(?:;|$)/.test(context.request.headers.get('cookie') || '');
  const noindex = requestUrl.pathname === '/admin' ||
    requestUrl.pathname.startsWith('/admin/') ||
    requestUrl.pathname.startsWith('/api/') ||
    requestUrl.pathname.startsWith('/data/');

  if (noindex || (!hasSeen && acceptsHtml && !requestUrl.pathname.startsWith('/api/'))) {
    const headers = new Headers(response.headers);
    if (noindex) headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    if (!hasSeen && acceptsHtml && !requestUrl.pathname.startsWith('/api/')) {
      const secure = requestUrl.protocol === 'https:' ? '; Secure' : '';
      headers.append('Set-Cookie', `b88_seen=1; Path=/; HttpOnly; SameSite=Lax${secure}`);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers
    });
  }
  return response;
});
