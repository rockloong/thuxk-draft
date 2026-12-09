import { build } from 'esbuild';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';

await mkdir('dist', { recursive: true });
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const { version: preactVersion } = JSON.parse(await readFile('node_modules/preact/package.json', 'utf8'));
const license = await readFile('node_modules/preact/LICENSE', 'utf8');
const libraryPaths = ['dist/preact.umd.js', 'hooks/dist/hooks.umd.js'];
const requirements = await Promise.all(libraryPaths.map(async path => {
  const bytes = await readFile(`node_modules/preact/${path}`);
  const hash = createHash('sha256').update(bytes).digest('hex');
  return `// @require      https://cdn.jsdelivr.net/npm/preact@${preactVersion}/${path}#sha256=${hash}`;
}));

const worker = await build({ entryPoints: ['src/worker.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', minify: false, legalComments: 'inline' });
// Keep the complete worker readable in the distributed script.
const workerSource = `const __WORKER_SOURCE__ = '(' + function runPlannerWorker() {\n${worker.outputFiles[0].text}\n}.toString() + ')();';`;
function metadata(name, requireLibraries = false) {
  return `// ==UserScript==
// @name         ${name}
// @namespace    thu-course-planner
// @version      ${version}
// @description  清华选课前排课：添加心愿、比较教学班、查看冲突方案。
// @match        https://zhjwxk.cic.tsinghua.edu.cn/xkBks.vxkBksJxjhBs.do*
// @match        https://zhjwxk.cic.tsinghua.edu.cn/xkBks.vxkBksXkbBs.do*
${requireLibraries ? requirements.join('\n') + '\n' : ''}// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @run-at       document-idle
// @noframes
// @license      MIT
// ==/UserScript==
/*! Preact ${preactVersion} (MIT)
Source: https://github.com/preactjs/preact/tree/${preactVersion}
${license}
*/`;
}
const options = {
  entryPoints: ['src/main.tsx'], bundle: true, format: 'iife', target: 'es2022', charset: 'utf8',
  jsx: 'transform', jsxFactory: 'h', jsxFragment: 'Fragment',
  loader: { '.css': 'text' }, legalComments: 'inline', minify: false,
};
const sourceLibraries = { preact: resolve('node_modules/preact/src/index.js'), 'preact/hooks': resolve('node_modules/preact/hooks/src/index.js') };
const requiredLibraries = {
  name: 'userscript-requires',
  setup(build) {
    build.onResolve({ filter: /^preact(?:\/hooks)?$/ }, args => ({ path: args.path, namespace: 'userscript-requires' }));
    build.onLoad({ filter: /.*/, namespace: 'userscript-requires' }, args => ({
      contents: args.path === 'preact'
        ? 'export const {h, Fragment, render} = preact;'
        : 'export const {useEffect, useMemo, useRef, useState} = preactHooks;',
    }));
  },
};

// Existing installations keep their identity and GM storage when updated.
await build({ ...options, alias: sourceLibraries, outfile: 'dist/thu-course-planner.user.js', banner: { js: metadata('清华拟排课') + '\n' + workerSource }, define: { __PREVIEW__: 'false' } });
await build({ ...options, plugins: [requiredLibraries], outfile: 'dist/thuxk-draft.user.js', banner: { js: metadata('THUxk Draft', true) + '\n' + workerSource }, define: { __PREVIEW__: 'false' } });
await build({ ...options, alias: sourceLibraries, outfile: 'dist/preview.js', banner: { js: workerSource }, define: { __PREVIEW__: 'true' } });
await writeFile('dist/THIRD_PARTY_NOTICES.txt', `Preact ${preactVersion} (MIT)\nhttps://github.com/preactjs/preact/tree/${preactVersion}\n\n${license}\n`);
console.log(`已生成 THUxk Draft ${version} 发布包、已有安装更新包和本地预览。`);
