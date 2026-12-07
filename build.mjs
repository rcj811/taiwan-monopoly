import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, rmSync } from 'fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
await esbuild.build({
  entryPoints: { app: 'src/main.js' }, bundle: true, splitting: true, format: 'esm', outdir: 'dist',
  minify: true, sourcemap: false, target: ['es2020'], chunkNames: 'chunks/[name]-[hash]', legalComments: 'none',
  logLevel: 'info',
});
