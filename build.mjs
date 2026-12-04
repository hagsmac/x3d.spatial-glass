// node build.mjs [--serve PORT]: dist/glass.html, one self-contained page.
// A small ES-module bundler: each module becomes a function in one script, so the
// x3d.style grammar runs here unchanged. Handles the import/export forms the sources use.
import { readFileSync as rd, writeFileSync as wr, mkdirSync } from 'node:fs';
import { join, dirname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { gzipSync } from 'node:zlib';
import { existsSync } from 'node:fs';

const H = dirname(fileURLToPath(import.meta.url)), S = join(H, 'src');
mkdirSync(join(H, 'dist'), { recursive: true });

function bundle(entry) {
  const mods = new Map(), order = [];
  const visit = (rel) => {
    const id = normalize(rel);
    if (mods.has(id)) return id;
    mods.set(id, null);
    let code = rd(join(S, id), 'utf8');
    const deps = [];
    const dir = dirname(id);
    const req = (spec) => { const d = visit(join(dir, spec)); deps.push(d); return `__m[${JSON.stringify(d)}]`; };
    if (/\.json(ld)?$/.test(id)) { mods.set(id, `return ${code.trim()};`); order.push(id); return id; }
    const names = [];
    code = code
      .replace(/^import \* as (\w+) from '([^']+)';?/gm, (_, n, s) => `const ${n} = ${req(s)};`)
      .replace(/^import (\w+) from '([^']+)';?/gm, (_, n, s) => `const ${n} = ${req(s)};`)
      .replace(/^import \{([^}]+)\} from '([^']+)';?/gm, (_, l, s) => `const {${l.replace(/(\w+) as (\w+)/g, '$1: $2')}} = ${req(s)};`)
      .replace(/^export (async function\*?|function\*?|class|const|let) (\w+)/gm, (_, k, n) => { names.push(n); return `${k} ${n}`; })
      .replace(/^export \{([^}]+)\};?/gm, (_, l) => { l.split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => names.push(x)); return ''; });
    if (/^\s*(import|export) /m.test(code)) throw new Error(`unhandled import/export in ${id}`);
    mods.set(id, `${code}\nreturn { ${names.join(', ')} };`);
    order.push(id);
    return id;
  };
  visit(entry);
  return `(function () {\n'use strict';\nconst __m = {};\n${order.map((id) => `// ---- ${id}\n__m[${JSON.stringify(id)}] = (function () {\n${mods.get(id)}\n})();`).join('\n')}\n})();`;
}

export function build() {
  const noClose = (t) => t.replace(/<\/script/gi, '<\\/script');
  let h = rd(join(S, 'glass.html'), 'utf8');
  const w = join(H, 'wgpu'), wg = existsSync(join(w, 'x3d_web_bg.wasm')) ? `<script type="text/plain" id="wgpu-wasm">${gzipSync(rd(join(w, 'x3d_web_bg.wasm')), { level: 9 }).toString('base64')}</script><script type="text/plain" id="wgpu-js">${noClose(rd(join(w, 'x3d_web.js'), 'utf8'))}</script>` : '';
  h = h.replace('/*@@CSS@@*/', () => rd(join(S, 'glass.css'), 'utf8')).replace('@@WGPU@@', () => wg).replace('@@SCRIPT@@', () => `<script>${noClose(bundle('main.mjs'))}</script>`);
  wr(join(H, 'dist', 'glass.html'), h);
  return h.length;
}

const n = build();
console.log('glass', (n / 1048576).toFixed(2), 'MiB');
const i = process.argv.indexOf('--serve');
if (i > 0) {
  // The same rules an artifact page runs under: scripts only inline or from the allowed CDNs, fetch only same-origin.
  const csp = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net/npm/ https://unpkg.com https://cdn.tailwindcss.com; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'self' data: blob:; font-src data:; worker-src blob:";
  http.createServer((q, r) => {
    try { build(); } catch (e) { r.writeHead(500); return r.end(String(e.stack)); }
    const f = q.url.split(/[?#]/)[0];
    if (f !== '/' && f !== '/glass.html') { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp, 'cache-control': 'no-store' });
    r.end(rd(join(H, 'dist', 'glass.html')));
  }).listen(+process.argv[i + 1], () => console.log('serving on', process.argv[i + 1]));
}
