import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync } from 'fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
import { execSync } from 'child_process';
const sh = c => { try { return execSync(c, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } };
const count = sh('git rev-list --count HEAD') || '0';
const sha = (process.env.GITHUB_SHA || sh('git rev-parse HEAD') || 'local').slice(0, 7);
const now = new Date(Date.now() + 8 * 3600 * 1000).toISOString(); // 台灣時間
const VERSION = `v1.${count}・${now.slice(5, 10).replace('-', '/')} ${now.slice(11, 16)}・${sha}`;
console.log('version', VERSION);
const r = await esbuild.build({
  define: { __VERSION__: JSON.stringify(VERSION) },
  entryPoints: { app: 'src/main.js' }, bundle: true, splitting: true, format: 'esm', outdir: 'dist',
  minify: true, sourcemap: false, target: ['es2020'], chunkNames: 'chunks/[name]-[hash]', entryNames: '[name]-[hash]',
  legalComments: 'none', logLevel: 'info', metafile: true,
});
// 把 index.html 裡的 app.js、style.css 換成帶版本號的檔名，更新後瀏覽器一定會載入新版
const app = Object.keys(r.metafile.outputs).find(f => /dist\/app-[A-Z0-9]+\.js$/.test(f)).replace('dist/', '');
const ver = app.match(/app-([A-Z0-9]+)\.js/)[1];
let html = readFileSync('dist/index.html', 'utf8');
html = html.replace('src="app.js"', `src="${app}"`).replace('href="style.css"', `href="style.css?v=${ver}"`).replace('</head>', `<meta name="app-version" content="${VERSION}">\n</head>`);
writeFileSync('dist/index.html', html);
console.log('entry', app);
writeFileSync('dist/version.txt', VERSION + '\n');
