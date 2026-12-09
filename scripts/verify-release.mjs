import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import { parseHTML } from 'linkedom';

const semester = '2026-2027-2';
const storageKey = `thu-course-planner:v1:${semester}`;
const fixture = await readFile('tests/fixtures/catalog.html', 'utf8');
const libraries = await Promise.all(['dist/preact.umd.js', 'hooks/dist/hooks.umd.js'].map(path => readFile(`node_modules/preact/${path}`, 'utf8')));

for (const [file, name, externalLibraries] of [
  ['thu-course-planner.user.js', '清华拟排课', false],
  ['thuxk-draft.user.js', 'THUxk Draft', true],
]) {
  const script = await readFile(`dist/${file}`, 'utf8');
  assert.ok(script.includes(`// @name         ${name}\n`));
  assert.ok(script.includes('// @namespace    thu-course-planner\n'));
  assert.equal((script.match(/^\/\/ @require /gm) || []).length, externalLibraries ? 2 : 0);
  const { window, document } = parseHTML(`<html><body><form><input name="p_xnxq" value="${semester}"></form>${fixture}</body></html>`);
  const values = new Map();
  const context = createContext({
    document, window, HTMLElement: window.HTMLElement,
    location: new URL('https://zhjwxk.cic.tsinghua.edu.cn/xkBks.vxkBksJxjhBs.do?page=2'),
    URL, URLSearchParams, console, setTimeout, clearTimeout,
    GM_getValue: (key, fallback) => structuredClone(values.get(key) ?? fallback),
    GM_setValue: (key, value) => values.set(key, structuredClone(value)),
    GM_addValueChangeListener: () => {},
  });
  if (externalLibraries) for (const library of libraries) runInContext(library, context);
  runInContext(script, context);
  const shadow = document.getElementById('thu-course-planner').shadowRoot;
  assert.match(shadow.querySelector('h1').textContent, /THUxk Draft/);
  const buttons = [...document.querySelectorAll('table button')];
  assert.equal(buttons.length, 6);
  buttons[0].click();
  assert.equal(buttons[0].textContent, '取消心愿');
  assert.equal(values.get(storageKey).wishes.length, 1);
  buttons[0].click();
  assert.equal(values.get(storageKey).wishes.length, 0);

  const messages = [];
  const worker = { postMessage: message => messages.push(message) };
  const workerSource = runInContext('__WORKER_SOURCE__', context);
  runInContext(workerSource, createContext({ self: worker }));
  const occupancy = Array(42).fill(0);
  occupancy[7] = 65535;
  worker.onmessage({ data: { groups: [[{ occupancy }], [{ occupancy }]], fixed: [], weeks: 16 } });
  assert.equal(messages.at(-1).type, 'done');
  assert.equal(messages.at(-1).count, 1);
  assert.equal(messages.find(message => message.type === 'solutions').solutions[0].conflictPairs, 1);
  console.log(`${file}: 界面挂载、心愿切换、存储键和独立线程通过。`);
}
