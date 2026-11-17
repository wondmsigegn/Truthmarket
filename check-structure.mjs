// Run before pushing to GitHub:  node check-structure.mjs
// Confirms every folder the build needs is really present (a web upload that silently skips folders caused empty-src build errors).
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(dirname(fileURLToPath(import.meta.url))); // works from any folder
const must = [
  'client/package.json', 'client/tsconfig.json', 'client/vercel.json', 'client/index.html', 'client/src/main.tsx', 'client/src/App.tsx',
  'client/src/components', 'client/src/lib', 'client/src/i18n', 'client/src/auth',
  'server/package.json', 'server/tsconfig.json', 'server/src/server.ts',
  'server/src/middleware/errorHandler.ts', 'server/src/models', 'server/src/controllers', 'server/src/routes', 'server/src/services', 'server/src/utils',
  'render.yaml', 'vercel.json',
];
const count = (d) => (statSync(d).isDirectory() ? readdirSync(d, { recursive: true }).filter((f) => /\.(tsx?|css)$/.test(String(f))).length : 1);
let bad = 0;
for (const p of must) {
  if (!existsSync(p)) { console.log('MISSING ', p); bad++; }
  else if (statSync(p).isDirectory() && count(p) === 0) { console.log('EMPTY   ', p); bad++; }
}
const n = (d) => (existsSync(d) ? count(d) : 0);
console.log(`client/src: ${n('client/src')} source files, server/src: ${n('server/src')} source files`);
console.log(bad ? `\n${bad} problem(s). Fix before pushing.` : '\nStructure looks complete.');
process.exit(bad ? 1 : 0);
