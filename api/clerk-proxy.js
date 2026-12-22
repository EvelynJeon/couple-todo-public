import {clerkFrontendApiProxy} from '@clerk/backend/proxy';

const proxyUrl = process.env.CLERK_PROXY_URL;

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (!proxyUrl || !process.env.CLERK_SECRET_KEY?.startsWith('sk_live_')) {
      return new Response('Not found', {status:404});
    }

    const proxy = new URL(proxyUrl);
    if (url.origin !== proxy.origin) return new Response('Not found', {status:404});
    if (url.pathname === '/api/clerk-proxy') {
      const path = url.searchParams.get('__clerk_path');
      if (!path) return new Response('Not found', {status:404});
      url.pathname = proxy.pathname + '/' + path;
    }
    url.searchParams.delete('__clerk_path');
    if (!url.pathname.startsWith(proxy.pathname + '/')) {
      return new Response('Not found', {status:404});
    }

    const headers = new Headers(request.headers);
    headers.set('x-forwarded-host', proxy.host);
    headers.set('x-forwarded-proto', 'https');
    headers.delete('cf-connecting-ip');
    headers.delete('x-real-ip');
    const clientIp = headers.get('x-vercel-forwarded-for');
    if (clientIp) headers.set('x-forwarded-for', clientIp);

    return clerkFrontendApiProxy(new Request(url, {
      method:request.method,
      headers,
      body:request.body,
      duplex:'half',
      signal:request.signal
    }), {proxyPath:proxy.pathname});
  }
};
