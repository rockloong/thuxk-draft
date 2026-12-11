import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DOMParser, parseHTML } from 'linkedom';
import { build } from 'esbuild';
import { createContext, runInContext } from 'node:vm';
import { CourseSource, readCatalog, readSelected } from '../src/catalog';
import { prepare, parseTime, overlap } from '../src/time';
import { metrics, solve } from '../src/solver';
import { reviewConflicts, restrictionHint } from '../src/policy';
import type { Section, Solution, SolverInput, SolverMessage } from '../src/model';
import { readPageContext } from '../src/page';

const origin = 'https://zhjwxk.cic.tsinghua.edu.cn';
const semester = '2026-2027-2';
function section(code: string, rawTime: string, seq = '0'): Section {
  return { semester, code, seq, name: code, teacher: '教师', credits: '3', rawTime, notes: '', secondary: false, labUrl: '', url: '' };
}
function run(input: SolverInput) {
  const solutions: Solution[] = [];
  let done: Extract<SolverMessage, { type: 'done' }> | undefined;
  solve(input, message => {
    if (message.type === 'solutions') solutions.push(...message.solutions);
    if (message.type === 'done') done = message;
  });
  return { solutions, done: done! };
}

test('真实三门课即使完全冲突也生成课表，冲突定位到周二第二节', () => {
  const input = { weeks: 16, fixed: [], groups: [
    [prepare(section('34100453', '2-2(全周)'))],
    [prepare(section('20740124', '4-6(全周),2-3(全周)'))],
    [prepare(section('30430153', '2-2(全周)'))],
  ] };
  const conflict = run(input);
  assert.equal(conflict.solutions.length, 1);
  assert.equal(conflict.solutions[0].conflictPairs, 1);
  const review = reviewConflicts(input.groups.flat(), 16);
  assert.equal(review.conflicts.length, 1);
  assert.equal(review.conflicts[0].day, 2);
  assert.equal(review.conflicts[0].period, 2);
  assert.ok(review.notices.some(n => n.text.includes('全部上课时段')));
  assert.equal(run({ ...input, groups: input.groups.slice(0, 2) }).solutions.length, 1);
});

test('周次相交才冲突，必修的多个时段一起参与判断', () => {
  const a = prepare(section('A', '1-1(前八周),3-3(单周)'));
  assert.equal(overlap(a, prepare(section('B', '1-1(后八周),3-3(双周)'))).length, 0);
  assert.deepEqual(overlap(a, prepare(section('C', '3-3(2-5周)')))[0].weeks, [3, 5]);
  assert.deepEqual(parseTime('2-2(1、3、5周)').meetings[0].weeks, [1, 3, 5]);
  assert.deepEqual(parseTime('4-6(1-8单周)').meetings[0].weeks, [1, 3, 5, 7]);
});

test('旧版 Array.from 环境仍生成真实冲突周次和全部教学周', async () => {
  const bundled = await build({ entryPoints: ['src/time.ts'], bundle: true, write: false, format: 'cjs' });
  const context = createContext({ module: { exports: {} } });
  runInContext(await readFile('tests/fixtures/legacy-array-from.js', 'utf8'), context);
  runInContext(bundled.outputFiles[0].text, context);
  const time = context.module.exports as typeof import('../src/time');
  const full = time.overlap(time.prepare(section('机器学习', '2-2(全周)')), time.prepare(section('数学物理方程', '2-2(全周)')))[0];
  assert.deepEqual([...full.weeks], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);
  assert.equal(time.weeksLabel(full.weeks), '第 1–16 周');
  const partial = time.overlap(time.prepare(section('A', '2-2(9-12周)')), time.prepare(section('B', '2-2(全周)')))[0];
  assert.deepEqual([...partial.weeks], [9, 10, 11, 12]);
  assert.deepEqual([...time.teachingWeeks(3)], [1, 2, 3]);
  assert.equal(time.teachingWeeks(30).at(-1), 30);
});

test('未知时间与实验信息明确保留为待确认项', () => {
  assert.ok(prepare(section('A', '(8周)')).warnings.length);
  assert.ok(prepare(section('B', '')).warnings.length);
  const lab = prepare({ ...section('C', '2-2(全周)'), labUrl: '/lab' });
  assert.equal(lab.meetings.length, 1);
  assert.ok(lab.warnings.some(w => w.includes('实验')));
  assert.ok(parseTime('2-2(1-18周)', 16).warnings.length);
});

test('全部班次组合保留，时间相同的班次仍为不同方案', () => {
  const groups = Array.from({ length: 5 }, (_, course) => Array.from({ length: 5 }, (_, seq) => prepare(section(String(course), `${course + 1}-2(全周)`, String(seq)))));
  const result = run({ groups, fixed: [], weeks: 16 });
  assert.equal(result.solutions.length, 3125);
  assert.equal(new Set(result.solutions.map(s => s.choices.join(','))).size, 3125);
  assert.equal(result.done.count, 3125);
});

test('与已选课程冲突的方案保留，指标按全学期占用时段计算', () => {
  const fixed = prepare(section('F', '1-1(全周)'));
  const options = [prepare(section('A', '1-1(前八周)', '1')), prepare(section('A', '2-2(全周)', '2'))];
  const result = run({ fixed: [fixed], groups: [options], weeks: 16 });
  assert.deepEqual(result.solutions.map(s => s.choices), [[0], [1]]);
  assert.deepEqual(result.solutions.map(s => s.conflictPairs), [1, 0]);
  assert.equal(result.solutions[0].early, 16);
  assert.equal(metrics(prepare(section('B', '1-1(前八周)')).occupancy, 16).early, 8);
});

test('真实开课表读取完整字段，课程链接指向开课信息', async () => {
  const html = await readFile('tests/fixtures/catalog.html', 'utf8');
  const document = parseHTML(`<html><body>${html}</body></html>`).document as unknown as Document;
  const catalog = readCatalog(document, semester, origin);
  assert.equal(catalog.sections.length, 6);
  assert.equal(catalog.sections[0].code, '10421382');
  assert.equal(catalog.sections[0].teacher, '盛洁');
  assert.equal(catalog.sections[2].rawTime, '1-1(全周)');
  assert.ok(catalog.sections[0].url.includes('m=kkxxSearch'));
  assert.ok(catalog.sections[0].url.endsWith('#thu-plan-section=1'));
  assert.equal(catalog.sections[0].secondary, true);
});

test('真实空已选列表可识别，登录页不能被误判为零门课程', async () => {
  const html = await readFile('tests/fixtures/selected-empty.html', 'utf8');
  const document = parseHTML(`<html><body>${html}</body></html>`).document as unknown as Document;
  assert.deepEqual(readSelected(document), []);
  assert.throws(() => readSelected(parseHTML('<html><body>请登录</body></html>').document as unknown as Document), /未读到学校课程/);
  assert.throws(() => readCatalog(parseHTML('<html><body>请登录</body></html>').document as unknown as Document, semester, origin), /未读到开课/);
});

test('根据学校表头区分预选志愿和选课状态，空结果保持待核对', async () => {
  const html = await readFile('tests/fixtures/selected-empty.html', 'utf8');
  function records(header: string, status: string) {
    const doc = parseHTML(`<html><body>${html}</body></html>`).document;
    doc.querySelectorAll('td')[6].textContent = header;
    const row = doc.createElement('tr');
    const values = ['', '', '模拟课程', '90000001', '1', '', status, '示例教师', '1-1(全周)', '2', '', '', '', '', '否', ''];
    row.innerHTML = values.map(value => `<td>${value}</td>`).join('');
    doc.querySelector('table')!.append(row);
    return readSelected(doc as unknown as Document)[0];
  }
  assert.deepEqual(records('选课志愿', '第二志愿').registration, { status: 'preselected', label: '已预选', preference: '第二志愿' });
  assert.deepEqual(records('选课状态', '').registration, { status: 'recorded', label: '结果待核对', preference: '' });
  assert.equal(records('选课状态', '候补').registration?.status, 'waitlisted');
  assert.equal(records('选课状态', '未选中').registration?.label, '未选中');
  assert.equal(records('选课状态', '<img alt="选中">').registration?.status, 'confirmed');
});

test('真实六个教学班全部保留，三个与已选课冲突的方案单独标记', async () => {
  const html = await readFile('tests/fixtures/catalog.html', 'utf8');
  const doc = parseHTML(`<html><body>${html}</body></html>`).document as unknown as Document;
  const sections = readCatalog(doc, semester, origin).sections.map(s => prepare(s));
  const result = run({ groups: [sections], fixed: [prepare(section('固定课程', '1-1(全周)'))], weeks: 16 });
  assert.deepEqual(result.solutions.map(s => sections[s.choices[0]].seq), ['1', '2', '3', '4', '5', '6']);
  assert.deepEqual(result.solutions.map(s => s.conflictPairs), [0, 0, 1, 1, 1, 0]);
});

test('固定课程互相冲突仍保留，冲突对数不会随枚举分支累加', () => {
  const a = prepare(section('A', '1-1(全周),2-2(全周)'));
  const b = prepare(section('B', '1-1(全周),2-2(全周)'));
  const result = run({ fixed: [a, b], groups: [[prepare(section('C', '1-1(前八周)', '1')), prepare(section('C', '3-1(全周)', '2'))]], weeks: 16 });
  assert.deepEqual(result.solutions.map(s => s.conflictPairs), [3, 1]);
  assert.equal(run({ fixed: [a, b], groups: [], weeks: 16 }).solutions[0].conflictPairs, 1);
});

test('冲突规则区分局部与全部时段，实验链接不等同于实验课', () => {
  const a = prepare(section('A', '1-1(全周)'));
  const b = prepare(section('B', '1-1(前八周),2-2(全周)'));
  const review = reviewConflicts([a, b], 16);
  assert.equal(review.conflicts.length, 1);
  assert.equal(review.conflicts[0].weeks.length, 8);
  assert.equal(review.notices.length, 0);
  assert.equal(reviewConflicts([prepare(section('A', '1-1(单周)')), prepare(section('B', '1-1(双周)'))], 16).conflicts.length, 0);
  const lab = prepare({ ...section('C', '1-1(全周)'), name: '数据结构与算法', labUrl: '/lab' });
  assert.equal(restrictionHint(lab), '');
  assert.ok(reviewConflicts([a, lab], 16).notices[0].text.includes('全部已知时段'));
});

test('自修限制提示标明课程名称依据，并指出双方都受限的情况', () => {
  const sport = prepare({ ...section('A', '1-1(全周)'), name: '体育(1)' });
  const lab = prepare({ ...section('B', '1-1(前八周)'), name: '大学物理实验' });
  const review = reviewConflicts([sport, lab], 16);
  assert.equal(restrictionHint(sport), '体育课');
  assert.equal(restrictionHint(lab), '实验课');
  assert.equal(review.notices.length, 3);
  assert.ok(review.notices.some(n => n.text.includes('不能通过自修其中一门解决冲突')));
  assert.ok(review.notices.every(n => n.source.startsWith('https://')));
  assert.equal(reviewConflicts([sport, prepare(section('C', '2-2(全周)'))], 16).notices.length, 0);
});

test('查询重新建立结果集并读完每页，重复页明确报错', async t => {
  const html = await readFile('tests/fixtures/catalog.html', 'utf8');
  const doc = parseHTML(html).document;
  const rows = Array.from(doc.querySelectorAll('tr')).map(r => r.outerHTML);
  const oldFetch = globalThis.fetch;
  const oldParser = globalThis.DOMParser;
  globalThis.DOMParser = DOMParser as unknown as typeof globalThis.DOMParser;
  t.after(() => { globalThis.fetch = oldFetch; globalThis.DOMParser = oldParser; });
  const requests: URL[] = [];
  globalThis.fetch = async input => {
    const url = new URL(String(input)); requests.push(url);
    const first = url.searchParams.get('page') === '-1';
    const body = `<html><body><table>${rows[0]}${(first ? rows.slice(1, 4) : rows.slice(4, 7)).join('')}</table><p>第 ${first ? 1 : 2} 页 / 共 2 页（共 6 条记录）</p></body></html>`;
    return new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  };
  const source = new CourseSource(semester, origin);
  assert.equal((await source.offerings('10421382')).length, 6);
  assert.deepEqual(requests.map(r => r.searchParams.get('page')), ['-1', '2']);
  assert.equal(requests[0].searchParams.get('p_kcm'), '');
  globalThis.fetch = async () => new Response(`<html><body><table>${rows.slice(0, 4).join('')}</table><p>第 1 页 / 共 2 页（共 6 条记录）</p></body></html>`, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  source.clear();
  await assert.rejects(source.offerings('10421382'), /分页未正确切换/);
});

test('表单提交后的实际页面决定启用与学期，登录页和已选列表保持原状', async () => {
  const html = await readFile('tests/fixtures/catalog.html', 'utf8');
  const doc = parseHTML(`<html><body><form><input name="m" value="kkxxSearch"><select name="p_xnxq"><option selected value="2026-2027-1">秋季</option></select></form>${html}</body></html>`).document as unknown as Document;
  const url = new URL(`${origin}/xkBks.vxkBksJxjhBs.do?p_xnxq=2026-2027-2`);
  assert.deepEqual(readPageContext(doc, url), { semester: '2026-2027-1', mode: 'catalog' });
  const login = parseHTML('<html><body>请登录</body></html>').document as unknown as Document;
  assert.equal(readPageContext(login, new URL(`${url}&m=kkxxSearch`)), null);
  const selected = parseHTML(`<html><body>${await readFile('tests/fixtures/selected-empty.html', 'utf8')}</body></html>`).document as unknown as Document;
  const calendarUrl = new URL(`${origin}/xkBks.vxkBksXkbBs.do?p_xnxq=2026-2027-2`);
  assert.equal(readPageContext(selected, calendarUrl), null);
  const calendar = parseHTML(`<html><body>${await readFile('tests/fixtures/calendar.html', 'utf8')}</body></html>`).document as unknown as Document;
  assert.deepEqual(readPageContext(calendar, calendarUrl), { semester, mode: 'calendar' });
});

test('完整脚本在首页、翻页和搜索结果挂载，点击加入和取消并同步其他页面', async () => {
  const bundled = await build({ entryPoints: ['src/main.tsx'], bundle: true, write: false, format: 'iife', loader: { '.css': 'text' }, define: { __PREVIEW__: 'false', __WORKER_SOURCE__: '""' } });
  const table = parseHTML(await readFile('tests/fixtures/catalog.html', 'utf8')).document;
  const rows = Array.from(table.querySelectorAll('tr')).map(r => r.outerHTML);
  const values = new Map<string, unknown>();
  const listeners: { page: Document; key: string; fn: (...args: unknown[]) => void }[] = [];
  function page(path: string, pageRows: string[]) {
    const { window, document } = parseHTML(`<html><body><form method="post"><input type="hidden" name="m" value="kkxxSearch"><input type="hidden" name="p_xnxq" value="${semester}"></form><table>${rows[0]}${pageRows.join('')}</table></body></html>`);
    const doc = document as unknown as Document;
    const context = createContext({ document, window, HTMLElement: window.HTMLElement, location: new URL(path, origin), URL, URLSearchParams, console, setTimeout, clearTimeout,
      GM_getValue: (key: string, fallback: unknown) => structuredClone(values.get(key) ?? fallback),
      GM_setValue: (key: string, value: unknown) => {
        const previous = values.get(key); values.set(key, structuredClone(value));
        for (const l of listeners) if (l.key === key && l.page !== doc) l.fn(key, previous, structuredClone(value), true);
      },
      GM_addValueChangeListener: (key: string, fn: (...args: unknown[]) => void) => listeners.push({ page: doc, key, fn }),
    });
    runInContext(bundled.outputFiles[0].text, context);
    return { document: doc, buttons: Array.from(doc.querySelectorAll('table button')) as HTMLButtonElement[] };
  }
  const first = page(`/xkBks.vxkBksJxjhBs.do?m=kkxxSearch&p_xnxq=${semester}`, rows.slice(1, 4));
  const next = page('/xkBks.vxkBksJxjhBs.do?page=2', rows.slice(4));
  const search = page('/xkBks.vxkBksJxjhBs.do', [rows[4]]);
  assert.equal(first.buttons.length, 3);
  assert.equal(next.buttons.length, 3);
  assert.equal(search.buttons.length, 1);
  first.buttons[0].click();
  next.buttons[0].click();
  assert.equal(search.buttons[0].textContent, '取消心愿');
  assert.equal(search.buttons[0].disabled, false);
  assert.equal(search.buttons[0].getAttribute('aria-pressed'), 'true');
  search.buttons[0].click();
  assert.equal(next.buttons[0].textContent, '加入心愿');
  assert.equal(first.buttons[0].textContent, '取消心愿');
  const key = `thu-course-planner:v1:${semester}`;
  assert.deepEqual((values.get(key) as { wishes: { chosen: string[] }[] }).wishes[0].chosen, ['1']);
  first.buttons[0].click();
  assert.equal((values.get(key) as { wishes: unknown[] }).wishes.length, 0);
  assert.equal(first.buttons[0].textContent, '加入心愿');
});
