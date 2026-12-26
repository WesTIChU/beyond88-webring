import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';

export default defineConfig({
  output: 'server',
  adapter: cloudflare(),
  // The site does not use Astro sessions. Avoid creating an unused Cloudflare
  // KV binding while keeping server rendering enabled for D1 API routes.
  session: { driver: 'memory' },
  vite: { ssr: { external: ['cloudflare:workers'] } }
});
