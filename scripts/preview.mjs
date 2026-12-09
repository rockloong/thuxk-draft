import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseHTML } from 'linkedom';
import { examples, offeringHeader, offeringRow, escape } from '../tests/data.mjs';

const catalogHtml = await readFile('tests/fixtures/catalog.html', 'utf8');
const catalogDoc = parseHTML(catalogHtml).document;
const catalogRows = Array.from(catalogDoc.querySelectorAll('tr')).slice(1).map(row => row.outerHTML);
const actualGrid = await readFile('tests/fixtures/calendar.html', 'utf8');
const actualEmpty = await readFile('tests/fixtures/selected-empty.html', 'utf8');
const legacyArrayFrom = await readFile('tests/fixtures/legacy-array-from.js', 'utf8');
const registeredRows = [...examples.map(offeringRow), ...catalogRows];
const schoolPath = '/xkBks.vxkBksXkbBs.do';
const catalogPath = '/xkBks.vxkBksJxjhBs.do';
let requests = [];

const wrap = (body, script = true) => `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>THUxk Draft · 本地预览</title><style>body{margin:0;font:14px/1.6 "Microsoft YaHei",sans-serif;color:#333}body>h2,body>p,body>form{margin:18px 24px}body>table{margin:18px 24px;border-collapse:collapse;width:calc(100% - 48px)}body>table td{border:1px solid #ddd;padding:8px}body>table tr:first-child{background:#e8ebe5}body>table .trunk{display:block;max-width:220px}button,input,select{font:inherit}input,button,select{padding:5px 9px}</style></head><body>${body}${script ? `<script>${legacyArrayFrom}</script><script src="/preview.js"></script>` : ''}</body></html>`;

const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1:4173');
  requests.push(`${req.method} ${url.pathname}${url.search}`);
  if (requests.length > 200) requests.shift();
  try {
    if (['/preview.js', '/thu-course-planner.user.js', '/thuxk-draft.user.js'].includes(url.pathname)) {
      const name = url.pathname.slice(1);
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(await readFile(`dist/${name}`)); return;
    }
    if (url.pathname === '/requests') {
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(requests)); return;
    }
    if (url.pathname === '/') {
      const body = `<h2>THUxk Draft · 本地预览</h2><p>预览使用已核实的公开课程样例与真实页面结构，不访问学校账号。</p><p><a href="${catalogPath}?m=kkxxSearch&p_xnxq=2026-2027-2">春季开课信息</a> · <a href="${schoolPath}?m=kbSearch&p_xnxq=2026-2027-2#thu-plan">春季拟排课表</a> · <a href="${schoolPath}?m=kbSearch&p_xnxq=2026-2027-1#thu-plan">秋季拟排课表（含一门模拟已选课）</a></p><p><a href="/thu-course-planner.user.js">安装油猴脚本</a></p>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(wrap(body, false)); return;
    }
    const term = url.searchParams.get('p_xnxq') || '2026-2027-2';
    let body;
    if (url.pathname === catalogPath) {
      let rows = registeredRows;
      if (term.endsWith('-1')) rows = [...rows, offeringRow({ code: '90000001', seq: '1', name: '已选课程验收样例', teacher: '示例教师', credits: '2', rawTime: '1-1(全周)', notes: '', secondary: false, labUrl: '' })];
      const code = url.searchParams.get('p_kch');
      const name = url.searchParams.get('p_kcm');
      if (code) rows = rows.filter(row => parseHTML(row).document.querySelectorAll('td')[1]?.textContent === code);
      if (name) rows = rows.filter(row => parseHTML(row).document.querySelectorAll('td')[3]?.textContent.includes(name));
      const form = `<h2>一级课开课信息</h2><form method="get"><input type="hidden" name="m" value="kkxxSearch"><input type="hidden" name="p_xnxq" value="${escape(term)}"><label>课程名 <input name="p_kcm" value="${escape(name || '')}"></label> <button>查询</button> <a href="${schoolPath}?m=kbSearch&p_xnxq=${escape(term)}#thu-plan">一级课表</a></form>`;
      body = `${form}<table><tbody>${offeringHeader}${rows.join('')}</tbody></table><p>第 1 页 / 共 1 页（共 ${rows.length} 条记录）</p>`;
    } else if (url.pathname === schoolPath && url.searchParams.get('m') === 'kbSearch') {
      body = `<h2>一级课表</h2><p><a href="${schoolPath}?m=kbSearch&p_xnxq=${escape(term)}">课表显示</a> <a href="${schoolPath}?p_xnxq=${escape(term)}">列表显示</a></p>${actualGrid}`;
    } else if (url.pathname === schoolPath) {
      if (term.endsWith('-1')) {
        const doc = parseHTML(actualEmpty).document;
        const table = doc.querySelector('table');
        const header = table.querySelector('tr').outerHTML;
        const values = ['', '', '已选课程验收样例', '90000001', '1', '', '', '示例教师', '', '2', '', '', '', '', '否', ''];
        body = `<table>${header}<tr>${values.map(v => `<td>${escape(v)}</td>`).join('')}</tr></table>`;
      } else body = actualEmpty;
    } else {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('此链接用于查看学校课程详情，预览中未模拟。'); return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(wrap(body));
  } catch (error) { res.writeHead(500); res.end(String(error)); }
});
server.listen(4173, '127.0.0.1', () => console.log('本地验收页：http://127.0.0.1:4173'));

