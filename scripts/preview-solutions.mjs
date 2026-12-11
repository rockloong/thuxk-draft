import { build } from 'esbuild';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

await mkdir('.test-build', { recursive: true });
const worker = await build({ entryPoints: ['src/worker.ts'], bundle: true, write: false, format: 'iife', target: 'es2022' });
await build({
  entryPoints: ['tests/fixtures/solution-list.tsx'], outfile: '.test-build/solution-list.js',
  bundle: true, format: 'iife', target: 'es2022', charset: 'utf8',
  jsx: 'transform', jsxFactory: 'h', jsxFragment: 'Fragment', loader: { '.css': 'text' },
  define: { __PREVIEW__: 'true', __WORKER_SOURCE__: JSON.stringify(worker.outputFiles[0].text) },
});
const server = createServer(async (req, res) => {
  if (req.url === '/solution-list.js') {
    res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(await readFile('.test-build/solution-list.js'));
  } else if (new URL(req.url, 'http://127.0.0.1:4174').pathname === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>THUxk Draft · 课程显示与方案验收</title><body style="margin:8px"><div id="app"></div><script src="/solution-list.js"></script></body></html>');
  } else {
    res.writeHead(404); res.end();
  }
});
server.listen(4174, '127.0.0.1', () => console.log('30 方案验收：http://127.0.0.1:4174/'));
