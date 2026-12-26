import { cp, mkdir, writeFile } from 'node:fs/promises';

await mkdir('dist/server', { recursive: true });
await cp('dist/_worker.js', 'dist/server/worker', { recursive: true, force: true });
await writeFile('dist/server/index.js', "export { default } from './worker/index.js';\n");
