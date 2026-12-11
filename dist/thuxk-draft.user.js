// ==UserScript==
// @name         THUxk Draft
// @namespace    thu-course-planner
// @version      0.4.1
// @description  清华选课前排课：添加心愿、比较教学班、查看冲突方案。
// @match        https://zhjwxk.cic.tsinghua.edu.cn/xkBks.vxkBksJxjhBs.do*
// @match        https://zhjwxk.cic.tsinghua.edu.cn/xkBks.vxkBksXkbBs.do*
// @require      https://cdn.jsdelivr.net/npm/preact@10.29.8/dist/preact.umd.js#sha256=134b77bc803fa38661dc1b1e44e96eb0bb6a1a00edbb96d34dcde421b2e80b06
// @require      https://cdn.jsdelivr.net/npm/preact@10.29.8/hooks/dist/hooks.umd.js#sha256=5c29238e5dc99df306d7f7fff038591a397cfcfabb59f81fbdef43d670aa0566
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @run-at       document-idle
// @noframes
// @license      MIT
// ==/UserScript==
/*! Preact 10.29.8 (MIT)
Source: https://github.com/preactjs/preact/tree/10.29.8
The MIT License (MIT)

Copyright (c) 2015-present Jason Miller

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
const __WORKER_SOURCE__ = '(' + function runPlannerWorker() {
"use strict";
(() => {
  // src/model.ts
  var PERIODS = [
    ["08:00", "09:35", 95],
    ["09:50", "12:15", 145],
    ["13:30", "15:05", 95],
    ["15:20", "16:55", 95],
    ["17:05", "18:40", 95],
    ["19:20", "21:45", 145]
  ];

  // src/solver.ts
  function metrics(occupancy, termWeeks) {
    let early = 0;
    let variance = 0;
    for (let week = 0; week < termWeeks; week++) {
      const daily = new Array(7).fill(0);
      for (let day = 0; day < 7; day++) {
        for (let period = 0; period < 6; period++) {
          if (occupancy[day * 6 + period] & 1 << week) {
            daily[day] += PERIODS[period][2];
            if (period === 0) early++;
          }
        }
      }
      const average = daily.reduce((a, b) => a + b, 0) / 7;
      variance += daily.reduce((sum, minutes) => sum + ((minutes - average) / 60) ** 2, 0) / 7;
    }
    return { early, variance: variance / termWeeks };
  }
  function solve(input, emit) {
    const occupied = new Array(42).fill(0);
    let count = 0;
    let visited = 0;
    let batch = [];
    const add = (s) => s.occupancy.forEach((mask, i) => {
      occupied[i] |= mask;
    });
    const selected = [];
    let conflictPairs = 0;
    const pairCount = (s) => selected.filter((other) => s.occupancy.some((mask, i) => (mask & other.occupancy[i]) !== 0)).length;
    for (const fixed of input.fixed) {
      conflictPairs += pairCount(fixed);
      selected.push(fixed);
      add(fixed);
    }
    const order = input.groups.map((options, index) => ({ options, index })).sort((a, b) => a.options.length - b.options.length);
    const choices = new Array(input.groups.length);
    function search(depth) {
      if (depth === order.length) {
        batch.push({ choices: [...choices], conflictPairs, ...metrics(occupied, input.weeks) });
        count++;
        if (batch.length === 512) {
          emit({ type: "solutions", solutions: batch });
          batch = [];
        }
        return;
      }
      const group = order[depth];
      for (let i = 0; i < group.options.length; i++) {
        visited++;
        if (visited % 8192 === 0) emit({ type: "progress", visited, found: count });
        const section = group.options[i];
        const addedPairs = pairCount(section);
        conflictPairs += addedPairs;
        selected.push(section);
        const previous = occupied.slice();
        add(section);
        choices[group.index] = i;
        search(depth + 1);
        selected.pop();
        conflictPairs -= addedPairs;
        for (let slot = 0; slot < 42; slot++) occupied[slot] = previous[slot];
      }
    }
    search(0);
    if (batch.length) emit({ type: "solutions", solutions: batch });
    emit({ type: "done", count, visited });
  }

  // src/worker.ts
  var worker = self;
  worker.onmessage = (event) => {
    try {
      solve(event.data, (message) => worker.postMessage(message));
    } catch (error) {
      worker.postMessage({ type: "error", message: error instanceof Error ? error.message : "计算中断，请减少候选班次后重试" });
    }
  };
})();

}.toString() + ')();';
"use strict";
(() => {
  // userscript-requires:preact
  var { h, Fragment, render } = preact;

  // src/model.ts
  var PERIODS = [
    ["08:00", "09:35", 95],
    ["09:50", "12:15", 145],
    ["13:30", "15:05", 95],
    ["15:20", "16:55", 95],
    ["17:05", "18:40", 95],
    ["19:20", "21:45", 145]
  ];
  var DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  var sectionKey = (s) => `${s.code}:${s.seq}`;
  var sectionLabel = (s) => `${s.name} · ${s.teacher || "教师待定"} · ${s.seq} 班`;
  var semesterLabel = (s) => {
    const [start, end, term] = s.split("-");
    return `${start}—${end} 学年${{ "1": "秋", "2": "春", "3": "夏" }[term] || term}季`;
  };
  function emptyPlan() {
    return { version: 1, wishes: [], weeks: 16, preferences: { earlyFirst: true, distribution: "compact" } };
  }
  function catalogUrl(semester, code = "", seq = "", origin = location.origin) {
    const url = new URL("/xkBks.vxkBksJxjhBs.do", origin);
    url.searchParams.set("m", "kkxxSearch");
    url.searchParams.set("p_xnxq", semester);
    url.searchParams.set("page", "-1");
    for (const field of ["p_kcm", "p_zjjsxm", "p_kkdwnm", "p_kcflm", "p_skxq", "p_skjc", "p_xkwzsm", "p_rxklxm", "p_kctsm", "p_ssnj", "p_bkskyl_ig", "p_yjskyl_ig"]) url.searchParams.set(field, "");
    url.searchParams.set("p_kch", code);
    if (seq) url.hash = `thu-plan-section=${encodeURIComponent(seq)}`;
    return url.href;
  }
  function calendarUrl(semester, origin = location.origin) {
    const url = new URL("/xkBks.vxkBksXkbBs.do", origin);
    url.searchParams.set("m", "kbSearch");
    url.searchParams.set("p_xnxq", semester);
    url.hash = "thu-plan";
    return url.href;
  }

  // src/catalog.ts
  function cellText(cell) {
    if (!cell) return "";
    return (cell.getAttribute("title") || cell.querySelector("[title]")?.getAttribute("title") || cell.textContent || "").trim();
  }
  var tableRows = (table) => Array.from(table.querySelectorAll("tr")).filter((row) => row.closest("table") === table);
  var rowCells = (row) => Array.from(row.querySelectorAll(":scope > td, :scope > th"));
  function offeringTable(doc) {
    return Array.from(doc.querySelectorAll("table")).find((table) => {
      const row = tableRows(table)[0];
      const header = row ? rowCells(row) : [];
      return cellText(header[1]) === "课程号" && cellText(header[2]) === "课序号" && cellText(header[10]) === "上课时间";
    });
  }
  function offeringRows(table, semester, origin) {
    const offerings = [];
    for (const row of tableRows(table).slice(1)) {
      const c = rowCells(row);
      if (c.length < 19 || !/^\d+$/.test(cellText(c[1]))) continue;
      const code = cellText(c[1]);
      const seq = cellText(c[2]);
      const lab = c[15].querySelector("a[href]")?.getAttribute("href");
      offerings.push({ row, section: { semester, code, seq, name: cellText(c[3]), teacher: cellText(c[5]), credits: cellText(c[4]), rawTime: cellText(c[10]), notes: cellText(c[11]), secondary: cellText(c[14]) === "是", labUrl: lab ? new URL(lab, origin).href : "", url: catalogUrl(semester, code, seq, origin) } });
    }
    return offerings;
  }
  function readCatalog(doc, semester, origin) {
    const table = offeringTable(doc);
    if (!table) throw new Error("未读到开课信息表。请在选课系统重新登录后重试。");
    const sections = offeringRows(table, semester, origin).map((entry) => entry.section);
    const pages = Number(doc.body.textContent?.match(/共\s*(\d+)\s*页/)?.[1] || 1);
    const currentPage = Number(doc.body.textContent?.match(/第\s*(\d+)\s*页/)?.[1] || 1);
    const total = Number(doc.body.textContent?.match(/共\s*(\d+)\s*条/)?.[1] ?? sections.length);
    return { sections, pages, currentPage, total };
  }
  function readSelected(doc) {
    const table = Array.from(doc.querySelectorAll("table")).find((t) => {
      const row = tableRows(t)[0];
      const cells = row ? rowCells(row) : [];
      return cells && cellText(cells[2]) === "课程名" && cellText(cells[3]) === "课程号" && cellText(cells[4]) === "课序号";
    });
    if (!table) throw new Error("未读到已选课程列表。请打开“一级课表”确认登录状态，再刷新已选课程。");
    return tableRows(table).slice(1).map(rowCells).filter((c) => c.length >= 16 && /^\d+$/.test(cellText(c[3]))).map((c) => ({ code: cellText(c[3]), seq: cellText(c[4]) }));
  }
  async function fetchDocument(url) {
    const response = await fetch(url, { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(3e4) });
    if (!response.ok) throw new Error(`查询失败（${response.status}）。请稍后点击刷新。`);
    const bytes = await response.arrayBuffer();
    const declared = response.headers.get("content-type") || "";
    const prefix = new TextDecoder("ascii").decode(bytes.slice(0, 2048));
    const charset = /utf-?8/i.test(declared + prefix) ? "utf-8" : "gb18030";
    return new DOMParser().parseFromString(new TextDecoder(charset).decode(bytes), "text/html");
  }
  var CourseSource = class {
    constructor(semester, origin = location.origin) {
      this.semester = semester;
      this.origin = origin;
    }
    cache = /* @__PURE__ */ new Map();
    clear() {
      this.cache.clear();
    }
    offerings(code) {
      const existing = this.cache.get(code);
      if (existing) return existing;
      const promise = this.loadOfferings(code).catch((error) => {
        this.cache.delete(code);
        throw error;
      });
      this.cache.set(code, promise);
      return promise;
    }
    async loadOfferings(code) {
      const url = new URL(catalogUrl(this.semester, code, "", this.origin));
      const first = readCatalog(await fetchDocument(url.href), this.semester, this.origin);
      const sections = first.sections;
      for (let page2 = 2; page2 <= first.pages; page2++) {
        url.searchParams.set("page", String(page2));
        const next = readCatalog(await fetchDocument(url.href), this.semester, this.origin);
        if (next.currentPage !== page2 || next.sections.some((s) => sections.some((known) => sectionKey(known) === sectionKey(s)))) throw new Error("开课信息分页未正确切换。请重新查询这门课后重试。");
        sections.push(...next.sections);
      }
      if (sections.some((s) => s.code !== code) || sections.length !== first.total) throw new Error("开课查询结果发生变化。请点击刷新，重新读取这门课。");
      return sections;
    }
    async enrolled() {
      const url = new URL("/xkBks.vxkBksXkbBs.do", this.origin);
      url.searchParams.set("p_xnxq", this.semester);
      const identities = readSelected(await fetchDocument(url.href));
      const sections = [];
      for (const identity of identities) {
        const options = await this.offerings(identity.code);
        const section = options.find((s) => sectionKey(s) === sectionKey(identity));
        if (!section) throw new Error(`已选课程 ${identity.code}（${identity.seq} 班）未匹配到开课信息。请先核对该课程。`);
        sections.push(section);
      }
      return sections;
    }
  };

  // src/catalog-actions.ts
  function toggleWish(plan, section) {
    const wish = plan.wishes.find((w) => w.code === section.code);
    if (wish?.chosen.includes(section.seq)) {
      const chosen = wish.chosen.filter((seq) => seq !== section.seq);
      return { ...plan, wishes: chosen.length ? plan.wishes.map((w) => w.code === section.code ? { ...w, chosen } : w) : plan.wishes.filter((w) => w.code !== section.code) };
    }
    return { ...plan, wishes: wish ? plan.wishes.map((w) => w.code === section.code ? {
      ...w,
      sections: [...w.sections.filter((s) => s.seq !== section.seq), section],
      chosen: [...w.chosen, section.seq]
    } : w) : [...plan.wishes, { code: section.code, name: section.name, sections: [section], chosen: [section.seq] }] };
  }
  function mountCatalogActions(table, store, semester, url) {
    const doc = table.ownerDocument;
    const heading = doc.createElement("td");
    heading.textContent = "拟排课";
    tableRows(table)[0].append(heading);
    for (const { row, section } of offeringRows(table, semester, url.origin)) {
      const cell = doc.createElement("td");
      const button = doc.createElement("button");
      button.type = "button";
      button.style.cssText = 'font:13px/1.5 Arial,"Microsoft YaHei",sans-serif;padding:3px 8px;border:1px solid #a8afa9;border-radius:2px;color:#225b3b;cursor:pointer;white-space:nowrap';
      const update = () => {
        const chosen = !!store.get().wishes.find((w) => w.code === section.code)?.chosen.includes(section.seq);
        button.textContent = chosen ? "取消心愿" : "加入心愿";
        button.setAttribute("aria-pressed", String(chosen));
        button.title = chosen ? "取消当前教学班，保留其他已勾选的班次" : "将当前教学班加入心愿";
        button.style.background = chosen ? "#eaf2ed" : "#f7f7f7";
      };
      update();
      store.subscribe(update);
      button.addEventListener("click", () => store.update((plan) => toggleWish(plan, section)));
      cell.append(button);
      row.append(cell);
      if (url.hash === `#thu-plan-section=${encodeURIComponent(section.seq)}`) {
        row.style.outline = "2px solid #356947";
        row.scrollIntoView({ block: "center" });
      }
    }
  }

  // src/page.ts
  function readPageContext(doc, url) {
    const field = doc.querySelector('[name="p_xnxq"]');
    const semester = field?.value || url.searchParams.get("p_xnxq") || "";
    if (!/^\d{4}-\d{4}-[123]$/.test(semester)) return null;
    if (url.pathname.endsWith("/xkBks.vxkBksJxjhBs.do") && offeringTable(doc)) return { semester, mode: "catalog" };
    if (url.pathname.endsWith("/xkBks.vxkBksXkbBs.do") && doc.getElementById("a1_1")) return { semester, mode: "calendar" };
    return null;
  }

  // userscript-requires:preact/hooks
  var { useEffect, useMemo, useRef, useState } = preactHooks;

  // src/time.ts
  function weekNumbers(label, termWeeks) {
    let text = label.replace(/第|\s/g, "");
    const odd = text.includes("单");
    const even = text.includes("双");
    if (odd && even) return null;
    text = text.replace(/[单双]/g, "").replace(/周/g, "");
    if (text === "全" || !text) text = `1-${termWeeks}`;
    if (text === "前八" || text === "前8") text = "1-8";
    if (text === "后八" || text === "后8") text = "9-16";
    if (!/^\d+(?:-\d+)?(?:[,、]\d+(?:-\d+)?)*$/.test(text)) return null;
    const weeks = /* @__PURE__ */ new Set();
    for (const piece of text.split(/[,、]/)) {
      const [first, last = first] = piece.split("-").map(Number);
      if (first < 1 || last > 30 || last < first) return null;
      for (let week = first; week <= last; week++) {
        if ((!odd || week % 2 === 1) && (!even || week % 2 === 0)) weeks.add(week);
      }
    }
    return weeks.size ? [...weeks].sort((a, b) => a - b) : null;
  }
  function parseTime(raw, termWeeks = 16) {
    const text = raw.replace(/（/g, "(").replace(/）/g, ")").replace(/[－—–~～]/g, "-").replace(/\s/g, "");
    const meetings = [];
    const warnings = [];
    if (!text) return { meetings, warnings: ["开课信息尚未提供上课时间"] };
    const pattern = /([1-7])-([1-6])\(([^()]+)\)/g;
    const remainder = text.replace(pattern, (whole, day, period, label) => {
      const weeks = weekNumbers(label, termWeeks);
      if (!weeks) warnings.push(`请核对周次：${whole}`);
      else {
        meetings.push({ day: Number(day), period: Number(period), weeks, label });
        if (weeks.some((w) => w > termWeeks)) warnings.push(`时间包含第 ${Math.max(...weeks)} 周，请调整教学周数后重新计算`);
      }
      return "";
    }).replace(/[,，;；、]/g, "");
    if (remainder) warnings.push(`请核对未识别的时间：${remainder}`);
    return { meetings, warnings };
  }
  function prepare(section, termWeeks = 16) {
    const { meetings, warnings } = parseTime(section.rawTime, termWeeks);
    const occupancy = new Array(42).fill(0);
    for (const meeting of meetings) {
      const index = (meeting.day - 1) * 6 + meeting.period - 1;
      for (const week of meeting.weeks) occupancy[index] |= 1 << week - 1;
    }
    if (section.secondary) warnings.push("这门课涉及二级选课，请核对关联班次");
    if (section.labUrl) warnings.push("这门课有实验信息，请核对实验时间");
    return { ...section, meetings, occupancy, warnings };
  }
  function teachingWeeks(count) {
    const weeks = [];
    for (let week = 1; week <= count; week++) weeks.push(week);
    return weeks;
  }
  function overlap(a, b) {
    const collisions = [];
    for (let i = 0; i < 42; i++) {
      const mask = a.occupancy[i] & b.occupancy[i];
      if (!mask) continue;
      const weeks = teachingWeeks(30).filter((w) => mask & 1 << w - 1);
      collisions.push({ day: Math.floor(i / 6) + 1, period: i % 6 + 1, weeks });
    }
    return collisions;
  }
  function weeksLabel(weeks) {
    const ranges = [];
    for (let i = 0; i < weeks.length; i++) {
      const first = weeks[i];
      while (i + 1 < weeks.length && weeks[i + 1] === weeks[i] + 1) i++;
      ranges.push(first === weeks[i] ? `${first}` : `${first}–${weeks[i]}`);
    }
    return `第 ${ranges.join("、")} 周`;
  }
  function readableTime(raw, termWeeks = 16) {
    const parsed = parseTime(raw, termWeeks);
    if (parsed.warnings.length || !parsed.meetings.length) return raw || "时间待定";
    return parsed.meetings.map((m) => `${DAYS[m.day - 1]} ${PERIODS[m.period - 1][0]}–${PERIODS[m.period - 1][1]}（${m.label}）`).join("；");
  }

  // src/policy.ts
  var POLICY_SOURCES = {
    enrollment: "https://www.zlc.tsinghua.edu.cn/__local/B/AA/5F/7B0DFEBD614E6CF50716EF549D8_642315DF_1D6357.pdf#page=36",
    selfStudy: "https://www.tsinghua.edu.cn/info/1142/1108.htm",
    guide: "https://www.zlc.tsinghua.edu.cn/__local/A/73/B3/F9B581686E8C25718ACBB5E35FC_B356B109_2E450E.pdf#page=30",
    spring2027: "https://info.tsinghua.edu.cn/f/info/xxfb_fg/xnzx/template/detail?xxid=520a6678f4f4497db33a5c3f6ac0da9e"
  };
  function restrictionHint(section) {
    const title = section.name.replace(/\s/g, "");
    if (/^(?:体育|大学体育|重修体育|重补修体育)(?:$|[（(一二三四五六七八ⅠⅡⅢⅣⅤⅥ1-8])/.test(title)) return "体育课";
    if (/^(?:思想道德与法治|思想道德修养与法律基础|中国近现代史纲要|马克思主义基本原理(?:概论)?|毛泽东思想和中国特色社会主义理论体系概论|习近平新时代中国特色社会主义思想概论|形势与政策)(?:$|[（(])/.test(title)) return "思想政治理论课";
    if (/军事理论|军事技能|军事训练/.test(title)) return "军事理论与技能训练";
    if (/课程设计|综合论文训练/.test(title)) return "课程设计或综合论文训练";
    if (/实验(?:[（(][^）)]*[）)])?$/.test(title)) return "实验课";
    if (/实践|实习/.test(title)) return "实践类课程";
    return "";
  }
  function reviewConflicts(sections, termWeeks) {
    const conflicts = [];
    const notices = [];
    const involved = /* @__PURE__ */ new Set();
    for (let i = 0; i < sections.length; i++) for (let j = i + 1; j < sections.length; j++) {
      const left = sections[i], right = sections[j];
      const collisions = overlap(left, right);
      if (!collisions.length) continue;
      conflicts.push(...collisions.map((c) => ({ left, right, ...c })));
      involved.add(left);
      involved.add(right);
      const complete = [left, right].every((s) => !s.secondary && !s.labUrl && !parseTime(s.rawTime, termWeeks).warnings.length);
      const sameTime = left.occupancy.every((mask, slot) => mask === right.occupancy[slot]);
      if (sameTime) notices.push({
        text: `《${left.name}》与《${right.name}》的${complete ? "全部上课时段" : "全部已知时段"}重叠。请确认整门课程自修条件；不能仅依据“局部冲突”条款判断。`,
        source: POLICY_SOURCES.selfStudy
      });
      if (restrictionHint(left) && restrictionHint(right)) notices.push({
        text: `这两门课的名称均涉及自修限制：${sectionLabel(left)}、${sectionLabel(right)}。若课程类型确认属于限制范围，则不能通过自修其中一门解决冲突。`,
        source: POLICY_SOURCES.selfStudy
      });
    }
    for (const section of involved) {
      const hint = restrictionHint(section);
      if (hint) notices.push({
        text: `《${section.name}》按名称可能属于${hint}。该类型不在自修申请范围内，请核对课程类型，并确认能否自修另一门冲突课程。`,
        source: POLICY_SOURCES.selfStudy
      });
    }
    return { conflicts, notices };
  }

  // src/ui.tsx
  function EnrollmentStatus({ enrolled, loading = false }) {
    return /* @__PURE__ */ h("span", { class: `enrollment-status ${enrolled === null ? "unknown" : enrolled ? "enrolled" : "unselected"}` }, enrolled === null ? loading ? "读取中" : "待核对" : enrolled ? "已选上" : "未选上");
  }
  function teacherGroups(sections) {
    const groups = /* @__PURE__ */ new Map();
    for (const section of sections) {
      const teacher = section.teacher.trim() || "教师待定";
      const group = groups.get(teacher);
      if (group) group.push(section);
      else groups.set(teacher, [section]);
    }
    return [...groups];
  }
  function usePlan(store) {
    const [plan, setPlan] = useState(store.get());
    useEffect(() => store.subscribe(() => setPlan(store.get())), [store]);
    return plan;
  }
  function Timetable({ sections, fixed, hidden, week, conflicts, zoom }) {
    const viewport = useRef(null);
    const [size, setSize] = useState({ width: 0, height: 0 });
    useEffect(() => {
      const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
      observer.observe(viewport.current);
      return () => observer.disconnect();
    }, []);
    const colors = ["plum", "teal", "blue", "amber", "rose", "olive"];
    const codes = [...new Set(sections.map((s) => s.code))].sort();
    return /* @__PURE__ */ h("div", { class: "table-scroll", ref: viewport }, /* @__PURE__ */ h("table", { class: "timetable", style: { width: size.width ? Math.floor(size.width * zoom / 100) : "100%", height: size.height ? Math.floor(size.height * zoom / 100) : "100%", "--schedule-zoom": zoom / 100 }, "aria-label": week ? `第 ${week} 周拟排课表` : "全学期拟排课表" }, /* @__PURE__ */ h("thead", null, /* @__PURE__ */ h("tr", null, /* @__PURE__ */ h("th", { scope: "col" }, "时间"), DAYS.map((day) => /* @__PURE__ */ h("th", { scope: "col", key: day }, day)))), /* @__PURE__ */ h("tbody", null, PERIODS.map((period, index) => /* @__PURE__ */ h("tr", { key: period[0] }, /* @__PURE__ */ h("th", { scope: "row" }, /* @__PURE__ */ h("b", null, index + 1), /* @__PURE__ */ h("span", null, period[0]), /* @__PURE__ */ h("span", null, period[1])), DAYS.map((_, day) => {
      const clashes = conflicts.filter((c) => c.day === day + 1 && c.period === index + 1 && (!week || c.weeks.includes(week)));
      const entries = sections.filter((section) => !hidden.has(section.code)).flatMap((section) => section.meetings.filter((meeting) => meeting.day === day + 1 && meeting.period === index + 1 && (!week || meeting.weeks.includes(week))).map((meeting) => ({ section, meeting })));
      return /* @__PURE__ */ h("td", { key: day, class: clashes.length ? "clash-cell" : "", "aria-label": clashes.length ? "时间冲突" : void 0 }, !!clashes.length && /* @__PURE__ */ h("span", { class: "clash-marker", title: `该时段有课程冲突${clashes.some((c) => hidden.has(c.left.code) || hidden.has(c.right.code)) ? "，含隐藏课程" : ""}` }, "!"), /* @__PURE__ */ h("div", { class: `cell-events ${entries.length > 1 ? "multiple" : ""}` }, entries.map(({ section, meeting }, i) => /* @__PURE__ */ h("a", { class: `course ${fixed.has(sectionKey(section)) ? "enrolled-course" : "draft-course"} ${colors[codes.indexOf(section.code) % colors.length]}`, href: section.url, target: "_blank", rel: "noopener", key: `${sectionKey(section)}-${i}`, title: `${sectionLabel(section)}
${DAYS[day]} ${period[0]}–${period[1]} · ${weeksLabel(meeting.weeks)}
${fixed.has(sectionKey(section)) ? "已选上" : "未选上"}
点击查看开课信息` }, /* @__PURE__ */ h("div", { class: "course-title" }, /* @__PURE__ */ h(EnrollmentStatus, { enrolled: fixed.has(sectionKey(section)) }), /* @__PURE__ */ h("strong", null, section.name)), /* @__PURE__ */ h("span", null, section.teacher || "教师待定", " · ", section.seq, " 班"), !week && /* @__PURE__ */ h("small", null, weeksLabel(meeting.weeks))))));
    }))))));
  }
  function ConflictRules({ review, semester }) {
    if (!review.conflicts.length) return /* @__PURE__ */ h("p", { class: "clear-status" }, "已知时段无冲突");
    return /* @__PURE__ */ h("section", { class: "rule-panel", "aria-label": "冲突选课提醒" }, /* @__PURE__ */ h("h4", null, review.notices.length ? "有冲突 · 请核对自修条件" : "有冲突 · 需申请审批"), /* @__PURE__ */ h("p", null, "请在特殊原因补选期间提交申请，任课教师和开课院系两级审批通过后才能选入。此处保留拟排方案，审批结果需在学校系统确认。 ", /* @__PURE__ */ h("a", { href: POLICY_SOURCES.enrollment, target: "_blank", rel: "noopener" }, "选课管理办法第四条 ↗")), review.notices.map((notice, i) => /* @__PURE__ */ h("p", { class: "rule-notice", key: i }, notice.text, " ", /* @__PURE__ */ h("a", { href: notice.source, target: "_blank", rel: "noopener" }, "规则原文 ↗"))), /* @__PURE__ */ h("details", { open: true }, /* @__PURE__ */ h("summary", null, "查看冲突时段与规则依据"), /* @__PURE__ */ h("div", { class: "conflicts" }, review.conflicts.map((conflict, i) => /* @__PURE__ */ h("article", { class: "conflict", key: i }, /* @__PURE__ */ h("strong", null, /* @__PURE__ */ h("a", { href: conflict.left.url, target: "_blank", rel: "noopener" }, sectionLabel(conflict.left))), /* @__PURE__ */ h("span", null, "与 ", /* @__PURE__ */ h("a", { href: conflict.right.url, target: "_blank", rel: "noopener" }, sectionLabel(conflict.right))), /* @__PURE__ */ h("small", null, DAYS[conflict.day - 1], " ", PERIODS[conflict.period - 1][0], "–", PERIODS[conflict.period - 1][1], " · ", weeksLabel(conflict.weeks), "重叠")))), /* @__PURE__ */ h("ul", null, /* @__PURE__ */ h("li", null, "局部冲突可经任课教师同意后，自修其中一门的冲突部分。整门课程自修另有平均学分绩点 3.3 以上、教师同意和所在院系教学负责人批准等条件。"), /* @__PURE__ */ h("li", null, "思政、体育、实验、实践、军事理论与技能训练、课程设计、综合论文训练不在自修申请范围内。开课表没有完整的课程类型字段，请对照课程信息确认。", /* @__PURE__ */ h("a", { href: POLICY_SOURCES.selfStudy, target: "_blank", rel: "noopener" }, "学籍管理规定第十八条 ↗")), /* @__PURE__ */ h("li", null, "本科生及研究生体育课、苏世民书院课程、MBA 课程和部分网上不选课的课程，不开放网上补选申请。", /* @__PURE__ */ h("a", { href: POLICY_SOURCES.guide, target: "_blank", rel: "noopener" }, "本科生学习指南 5.9 ↗"))), semester === "2026-2027-2" && /* @__PURE__ */ h("p", null, "本学期特殊原因补选申请时间：2027 年 3 月 1 日 13:00 至 3 月 5 日 12:00。", /* @__PURE__ */ h("a", { href: POLICY_SOURCES.spring2027, target: "_blank", rel: "noopener" }, "Info 本学期通知 ↗")), /* @__PURE__ */ h("p", { class: "meta" }, "依据截至 2026-12-06 已核对的校方资料。已查资料未给出统一的冲突比例或门数上限，页面保留教师和院系审批要求。")));
  }
  function App({ semester, mode, store, source, showOriginal }) {
    const plan = usePlan(store);
    const wishesKey = JSON.stringify(plan.wishes);
    const [view, setView] = useState("plan");
    const [fixed, setFixed] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [busy, setBusy] = useState(false);
    const [progress, setProgress] = useState({ found: 0, visited: 0 });
    const [result, setResult] = useState(null);
    const [index, setIndex] = useState(0);
    const [week, setWeek] = useState(0);
    const [zoom, setZoom] = useState(100);
    const reviewDialog = useRef(null);
    const workerRef = useRef(null);
    const stopWorker = () => {
      if (workerRef.current) {
        workerRef.current.worker.terminate();
        URL.revokeObjectURL(workerRef.current.url);
        workerRef.current = null;
      }
    };
    async function refresh() {
      stopWorker();
      setBusy(false);
      setResult(null);
      setLoading(true);
      setError("");
      setNotice("");
      setFixed(null);
      source.clear();
      try {
        const selected = await source.enrolled();
        const refreshed = /* @__PURE__ */ new Map();
        for (const wish of store.get().wishes) refreshed.set(wish.code, await source.offerings(wish.code));
        store.update((current2) => ({ ...current2, wishes: current2.wishes.map((w) => ({ ...w, sections: refreshed.get(w.code) || w.sections })) }));
        setFixed(selected);
        setNotice(`已读取 ${selected.length} 门已选课程，开课信息已更新。`);
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : "读取失败，请刷新重试。");
      } finally {
        setLoading(false);
      }
    }
    useEffect(() => {
      if (mode === "calendar") void refresh();
      return () => stopWorker();
    }, []);
    useEffect(() => {
      if (mode === "calendar") showOriginal(view === "official");
    }, [view]);
    useEffect(() => {
      stopWorker();
      setBusy(false);
      setResult(null);
      setIndex(0);
      setWeek(0);
    }, [wishesKey, plan.weeks]);
    const fixedCodes = new Set((fixed || []).map((s) => s.code));
    const activeWishes = plan.wishes.filter((w) => !fixedCodes.has(w.code));
    const missing = activeWishes.filter((w) => !w.sections.some((s) => w.chosen.includes(s.seq)));
    const stale = activeWishes.filter((w) => w.chosen.some((seq) => !w.sections.some((s) => s.seq === seq)));
    function generate() {
      if (!fixed || missing.length || stale.length || loading || busy) return;
      stopWorker();
      setError("");
      setNotice("");
      setIndex(0);
      setResult(null);
      setProgress({ found: 0, visited: 0 });
      const input = {
        groups: activeWishes.map((w) => w.sections.filter((s) => w.chosen.includes(s.seq)).map((s) => prepare(s, plan.weeks))),
        fixed: fixed.map((s) => prepare(s, plan.weeks)),
        weeks: plan.weeks
      };
      const solutions = [];
      try {
        const url = URL.createObjectURL(new Blob([__WORKER_SOURCE__], { type: "text/javascript" }));
        const worker = new Worker(url);
        workerRef.current = { worker, url };
        setBusy(true);
        worker.onmessage = (event) => {
          const message = event.data;
          if (message.type === "solutions") solutions.push(...message.solutions);
          if (message.type === "progress") setProgress({ visited: message.visited, found: message.found });
          if (message.type === "done") {
            setResult({ ...input, solutions });
            setBusy(false);
            stopWorker();
          }
          if (message.type === "error") {
            setError(message.message);
            setBusy(false);
            stopWorker();
          }
        };
        worker.onerror = () => {
          setError("计算线程未能运行。请刷新页面后重试。");
          setBusy(false);
          stopWorker();
        };
        worker.postMessage(input);
      } catch (failure) {
        stopWorker();
        setBusy(false);
        setError(`无法开始计算：${failure instanceof Error ? failure.message : "请刷新页面后重试"}`);
      }
    }
    useEffect(() => {
      if (fixed && !loading && (plan.wishes.length || fixed.length)) generate();
    }, [fixed]);
    const sorted = useMemo(() => {
      if (!result) return [];
      const { earlyFirst, distribution } = plan.preferences;
      return [...result.solutions].sort((a, b) => {
        if (!!a.conflictPairs !== !!b.conflictPairs) return a.conflictPairs ? 1 : -1;
        if (earlyFirst && a.early !== b.early) return a.early - b.early;
        return distribution === "original" ? 0 : distribution === "compact" ? b.variance - a.variance : a.variance - b.variance;
      });
    }, [result, plan.preferences.earlyFirst, plan.preferences.distribution]);
    useEffect(() => setIndex(0), [plan.preferences.earlyFirst, plan.preferences.distribution]);
    const current = sorted[index];
    const sections = current && result ? [...result.fixed, ...current.choices.map((choice, group) => result.groups[group][choice])] : [];
    const hidden = new Set(plan.hiddenCourseCodes || []);
    const hiddenCount = sections.filter((s) => hidden.has(s.code)).length;
    const fixedKeys = new Set((result?.fixed || []).map(sectionKey));
    const setCourseVisible = (code, visible) => store.update((p) => ({
      ...p,
      hiddenCourseCodes: visible ? (p.hiddenCourseCodes || []).filter((c) => c !== code) : [.../* @__PURE__ */ new Set([...p.hiddenCourseCodes || [], code])]
    }));
    const review = reviewConflicts(sections, plan.weeks);
    const conflictFreeCount = result?.solutions.filter((s) => s.conflictPairs === 0).length ?? 0;
    const warnings = sections.flatMap((s) => s.warnings.map((w) => `${sectionLabel(s)}：${w}`));
    const updatePreferences = (change) => store.update((p) => ({ ...p, preferences: { ...p.preferences, ...change } }));
    return /* @__PURE__ */ h("section", { class: `planner ${mode} ${mode === "calendar" && view === "plan" ? "planning" : ""}`, "aria-label": "THUxk Draft" }, /* @__PURE__ */ h("header", { class: "toolbar" }, /* @__PURE__ */ h("h1", null, /* @__PURE__ */ h("span", { class: "prompt", "aria-hidden": "true" }, "$"), " THUxk Draft"), /* @__PURE__ */ h("span", { class: "semester" }, semesterLabel(semester)), /* @__PURE__ */ h("span", { class: "wish-total" }, "心愿：", plan.wishes.length, " 门"), false, /* @__PURE__ */ h("a", { class: "button ghost toolbar-action", href: mode === "catalog" ? calendarUrl(semester) : catalogUrl(semester), target: "_blank", rel: "noopener" }, mode === "catalog" ? "拟排课表" : "开课信息")), mode === "catalog" ? /* @__PURE__ */ h("p", { class: "catalog-note" }, "在课程行右侧加入或取消心愿，进入“拟排课表”比较各班次安排。") : /* @__PURE__ */ h(Fragment, null, /* @__PURE__ */ h("nav", { class: "tabs", "aria-label": "课表视图" }, /* @__PURE__ */ h("button", { class: view === "plan" ? "selected" : "", "aria-pressed": view === "plan", onClick: () => setView("plan") }, "拟排方案"), /* @__PURE__ */ h("button", { class: view === "official" ? "selected" : "", "aria-pressed": view === "official", onClick: () => setView("official") }, "已选课表 · 学校原页"), /* @__PURE__ */ h("span", null, "心愿按学期保存在本机")), view === "plan" && /* @__PURE__ */ h("main", { class: "workspace" }, /* @__PURE__ */ h("aside", { class: "sidebar" }, /* @__PURE__ */ h("div", { class: "section-title" }, /* @__PURE__ */ h("h2", null, "心愿课程"), /* @__PURE__ */ h("span", { class: "count" }, plan.wishes.length)), !plan.wishes.length && /* @__PURE__ */ h("div", { class: "empty-wishes" }, /* @__PURE__ */ h("p", null, "从开课信息中加入想上的课程。"), /* @__PURE__ */ h("a", { class: "button primary", href: catalogUrl(semester), target: "_blank", rel: "noopener" }, "去选课程")), /* @__PURE__ */ h("div", { class: "wish-list" }, plan.wishes.map((wish) => /* @__PURE__ */ h("article", { class: "wish", key: wish.code }, /* @__PURE__ */ h("details", { class: "course-group" }, /* @__PURE__ */ h("summary", null, /* @__PURE__ */ h("span", { class: "group-title" }, /* @__PURE__ */ h("strong", null, wish.name), /* @__PURE__ */ h("small", null, "候选 ", wish.sections.filter((s) => wish.chosen.includes(s.seq)).length, " / ", wish.sections.length, " 班")), /* @__PURE__ */ h("span", { class: "wish-status" }, /* @__PURE__ */ h(EnrollmentStatus, { enrolled: fixed === null ? null : fixedCodes.has(wish.code), loading }), hidden.has(wish.code) && /* @__PURE__ */ h("small", null, "课表已隐藏")), wish.sections.length === 1 && /* @__PURE__ */ h("span", { class: "single-teacher" }, wish.sections[0].teacher.trim() || "教师待定", " · ", wish.sections[0].seq, " 班")), /* @__PURE__ */ h("div", { class: "wish-tools" }, /* @__PURE__ */ h("a", { href: catalogUrl(semester, wish.code), target: "_blank", rel: "noopener", "aria-label": `查看${wish.name}的开课信息` }, "开课信息"), /* @__PURE__ */ h("button", { class: "text-button", "aria-label": `移除心愿 ${wish.name}`, onClick: () => store.update((p) => ({ ...p, wishes: p.wishes.filter((w) => w.code !== wish.code) })) }, "移除")), /* @__PURE__ */ h("p", { class: "meta" }, wish.code, " · 可接受的教学班"), fixedCodes.has(wish.code) && /* @__PURE__ */ h("p", { class: "inline-note" }, "已选 ", fixed?.find((s) => s.code === wish.code)?.seq, " 班，本门课沿用已选班次。"), /* @__PURE__ */ h("fieldset", { disabled: fixedCodes.has(wish.code) }, /* @__PURE__ */ h("legend", { class: "sr-only" }, wish.name, "的候选教学班"), teacherGroups(wish.sections).map(([teacher, sections2]) => /* @__PURE__ */ h("details", { class: "teacher-group", key: teacher }, /* @__PURE__ */ h("summary", null, /* @__PURE__ */ h("span", { class: "group-title" }, /* @__PURE__ */ h("strong", null, teacher), /* @__PURE__ */ h("small", null, "候选 ", sections2.filter((s) => wish.chosen.includes(s.seq)).length, " / ", sections2.length, " 班"))), /* @__PURE__ */ h("div", { class: "teacher-sections" }, sections2.map((section) => /* @__PURE__ */ h("label", { class: `section-choice ${wish.chosen.includes(section.seq) ? "checked" : ""}`, key: section.seq }, /* @__PURE__ */ h("input", { type: "checkbox", checked: wish.chosen.includes(section.seq), "aria-label": `${teacher} · ${section.seq} 班 · ${readableTime(section.rawTime, plan.weeks)}`, onChange: (event) => {
      const checked = event.currentTarget.checked;
      store.update((p) => ({ ...p, wishes: p.wishes.map((w) => w.code === wish.code ? { ...w, chosen: checked ? [...w.chosen, section.seq] : w.chosen.filter((seq) => seq !== section.seq) } : w) }));
    } }), /* @__PURE__ */ h("span", null, /* @__PURE__ */ h("strong", null, section.seq, " 班"), /* @__PURE__ */ h("small", null, readableTime(section.rawTime, plan.weeks)), (section.secondary || section.labUrl) && /* @__PURE__ */ h("small", { class: "attention" }, "有", section.secondary ? "二级课" : "实验", "信息待核对")))))))), wish.chosen.some((seq) => !wish.sections.some((s) => s.seq === seq)) && /* @__PURE__ */ h("div", { class: "inline-error" }, "原选班次已不在查询结果中。", /* @__PURE__ */ h("button", { class: "text-button", onClick: () => store.update((p) => ({ ...p, wishes: p.wishes.map((w) => w.code === wish.code ? { ...w, chosen: w.chosen.filter((seq) => w.sections.some((s) => s.seq === seq)) } : w) })) }, "移除失效班次")))))), /* @__PURE__ */ h("section", { class: "fixed-section" }, /* @__PURE__ */ h("div", { class: "section-title" }, /* @__PURE__ */ h("h2", null, "已选课程"), /* @__PURE__ */ h("span", { class: "count" }, fixed?.length ?? "…")), /* @__PURE__ */ h("p", { class: "meta" }, "已选课程固定在原教学班。"), fixed?.length ? /* @__PURE__ */ h("details", null, /* @__PURE__ */ h("summary", null, "查看已选课程"), /* @__PURE__ */ h("ul", { class: "fixed-list" }, fixed.map((s) => /* @__PURE__ */ h("li", { key: sectionKey(s) }, /* @__PURE__ */ h("a", { href: s.url, target: "_blank", rel: "noopener" }, sectionLabel(s)))))) : /* @__PURE__ */ h("p", { class: "meta" }, fixed ? "本学期已选列表为空。" : loading ? "正在读取学校的已选列表。" : "已选状态待核对，请刷新重试。"), /* @__PURE__ */ h("button", { class: "button ghost full", disabled: loading || busy, onClick: refresh }, loading ? "正在读取课程…" : "刷新已选和开课信息")), /* @__PURE__ */ h("details", { class: "preference-help" }, /* @__PURE__ */ h("summary", null, "排序与周次说明"), /* @__PURE__ */ h("p", null, "已知时段无冲突的方案排在前面。两组各自按早八和课量偏好排序，所有方案均保留。早八按全学期占用早八时段的次数计算。课量分布按每周每日占用时长的方差计算，再取全学期平均值。方差大更集中，方差小更平均。重叠时段在这两项指标中只计一次。"), /* @__PURE__ */ h("p", null, "全周、单双周按教学周数展开。前八周为第 1–8 周，后八周为第 9–16 周。默认 16 周，请按本学期安排调整。"))), /* @__PURE__ */ h("div", { class: "main-panel" }, /* @__PURE__ */ h("h2", { class: "sr-only" }, "拟排课表"), /* @__PURE__ */ h("section", { class: "preferences", "aria-label": "排课偏好" }, /* @__PURE__ */ h("label", { class: "check-label" }, /* @__PURE__ */ h("input", { type: "checkbox", checked: plan.preferences.earlyFirst, onChange: (e) => updatePreferences({ earlyFirst: e.currentTarget.checked }) }), "早八少的优先"), /* @__PURE__ */ h("label", null, "课量分布", /* @__PURE__ */ h("select", { value: plan.preferences.distribution, onChange: (e) => updatePreferences({ distribution: e.currentTarget.value }) }, /* @__PURE__ */ h("option", { value: "compact" }, "更集中"), /* @__PURE__ */ h("option", { value: "balanced" }, "更平均"), /* @__PURE__ */ h("option", { value: "original" }, "保持生成顺序"))), /* @__PURE__ */ h("label", null, "教学周数", /* @__PURE__ */ h("input", { class: "weeks-input", "aria-label": "教学周数", type: "number", min: "1", max: "30", value: plan.weeks, onChange: (e) => {
      const weeks = Number(e.currentTarget.value);
      if (Number.isInteger(weeks) && weeks >= 1 && weeks <= 30) store.update((p) => ({ ...p, weeks }));
    } })), /* @__PURE__ */ h("button", { class: "button primary", disabled: loading || busy || fixed === null || !!missing.length || !!stale.length || !plan.wishes.length && !fixed?.length, onClick: generate }, busy ? "正在计算…" : "生成全部方案")), /* @__PURE__ */ h("div", { "aria-live": "polite" }, error && /* @__PURE__ */ h("div", { class: "alert error", role: "alert" }, error), notice && /* @__PURE__ */ h("div", { class: "status" }, notice), !!missing.length && /* @__PURE__ */ h("div", { class: "alert warning" }, "请为", missing.map((w) => `《${w.name}》`).join("、"), "勾选至少一个教学班。"), busy && /* @__PURE__ */ h("div", { class: "alert working" }, /* @__PURE__ */ h("span", { class: "spinner" }), "已找到 ", progress.found.toLocaleString(), " 个方案，正在继续枚举。", /* @__PURE__ */ h("button", { class: "text-button", onClick: () => {
      stopWorker();
      setBusy(false);
      setNotice("计算已停止。重新生成可枚举全部方案。");
    } }, "停止计算"))), !result && !busy && /* @__PURE__ */ h("div", { class: "welcome" }, /* @__PURE__ */ h("h3", null, plan.wishes.length ? "尚未生成方案" : "暂无心愿课程"), /* @__PURE__ */ h("p", null, plan.wishes.length ? "确认左侧的教学班，点击“生成全部方案”。" : "在开课信息中加入心愿，再回到这里排课。"), /* @__PURE__ */ h("small", null, "心愿和偏好保存在本机，选课仍在学校系统完成。")), result && !sorted.length && /* @__PURE__ */ h("section", { class: "no-solution" }, /* @__PURE__ */ h("h3", null, "当前没有教学班组合"), /* @__PURE__ */ h("p", null, "请为每门心愿课程选择至少一个教学班。")), current && result && /* @__PURE__ */ h("section", { class: "results" }, /* @__PURE__ */ h("div", { class: "results-heading" }, /* @__PURE__ */ h("h3", null, "方案 ", index + 1, " ", /* @__PURE__ */ h("span", { class: "result-total" }, "/ ", sorted.length.toLocaleString())), /* @__PURE__ */ h("div", { class: "metrics" }, /* @__PURE__ */ h("span", null, "早八 ", /* @__PURE__ */ h("b", null, current.early), " 次 / 学期"), /* @__PURE__ */ h("span", null, "课量方差 ", /* @__PURE__ */ h("b", null, current.variance.toFixed(2))))), /* @__PURE__ */ h("div", { class: "result-controls" }, /* @__PURE__ */ h("div", { class: "pager" }, /* @__PURE__ */ h("button", { class: "button ghost", disabled: index === 0, onClick: () => setIndex((i) => i - 1), "aria-label": "上一个方案" }, "←"), /* @__PURE__ */ h("label", null, "方案", /* @__PURE__ */ h("input", { "aria-label": "方案编号", type: "number", min: "1", max: sorted.length, value: index + 1, onChange: (e) => setIndex(Math.max(0, Math.min(sorted.length - 1, (Number(e.currentTarget.value) || 1) - 1))) })), /* @__PURE__ */ h("span", null, "/ ", sorted.length.toLocaleString()), /* @__PURE__ */ h("button", { class: "button ghost", disabled: index === sorted.length - 1, onClick: () => setIndex((i) => i + 1), "aria-label": "下一个方案" }, "→")), /* @__PURE__ */ h("details", { class: "solution-picker" }, /* @__PURE__ */ h("summary", null, "方案列表"), /* @__PURE__ */ h("div", { class: "solution-menu" }, /* @__PURE__ */ h("p", { class: "meta" }, "已知时段无冲突 ", conflictFreeCount.toLocaleString(), " 个 · 有冲突 ", (sorted.length - conflictFreeCount).toLocaleString(), " 个"), /* @__PURE__ */ h("div", { class: "solution-strip", "aria-label": "方案列表" }, sorted.map((s, n) => {
      return /* @__PURE__ */ h("button", { class: n === index ? "active" : "", "aria-pressed": n === index, key: n, onClick: (event) => {
        setIndex(n);
        event.currentTarget.closest("details").open = false;
      } }, /* @__PURE__ */ h("strong", null, "方案 ", n + 1), /* @__PURE__ */ h("small", { class: s.conflictPairs ? "conflict-tag" : "" }, s.conflictPairs ? `${s.conflictPairs} 对课程冲突` : "已知时段无冲突"), /* @__PURE__ */ h("small", null, "早八 ", s.early, " 次 · 方差 ", s.variance.toFixed(2)));
    })))), /* @__PURE__ */ h("button", { class: `review-button ${review.conflicts.length ? "has-conflicts" : ""}`, onClick: () => reviewDialog.current.showModal() }, review.conflicts.length ? `${current.conflictPairs} 对冲突 · 核对条件` : "已知时段无冲突", warnings.length ? ` · ${warnings.length} 项待核对` : ""), /* @__PURE__ */ h("details", { class: "course-visibility" }, /* @__PURE__ */ h("summary", null, "课程显示（", sections.length - hiddenCount, "/", sections.length, "）"), /* @__PURE__ */ h("div", { class: "visibility-menu" }, /* @__PURE__ */ h("p", { class: "meta" }, "勾选要显示的课程。隐藏课程仍参与排课和冲突判断。"), /* @__PURE__ */ h("div", { class: "visibility-actions" }, /* @__PURE__ */ h("button", { class: "text-button", disabled: !result.fixed.length, onClick: () => store.update((p) => ({ ...p, hiddenCourseCodes: [.../* @__PURE__ */ new Set([...p.hiddenCourseCodes || [], ...result.fixed.map((s) => s.code)])] })) }, "隐藏已选上的课"), /* @__PURE__ */ h("button", { class: "text-button", onClick: () => store.update((p) => ({ ...p, hiddenCourseCodes: [] })) }, "全部显示")), /* @__PURE__ */ h("div", { class: "visibility-list" }, sections.map((s) => /* @__PURE__ */ h("label", { class: "visibility-choice", key: sectionKey(s) }, /* @__PURE__ */ h("input", { type: "checkbox", checked: !hidden.has(s.code), "aria-label": `在课表中显示${s.name}`, onChange: (e) => setCourseVisible(s.code, e.currentTarget.checked) }), /* @__PURE__ */ h("span", null, /* @__PURE__ */ h("strong", null, s.name), /* @__PURE__ */ h("small", null, s.teacher || "教师待定", " · ", s.seq, " 班")), /* @__PURE__ */ h(EnrollmentStatus, { enrolled: fixedKeys.has(sectionKey(s)) })))))), /* @__PURE__ */ h("label", { class: "week-picker" }, "查看", /* @__PURE__ */ h("select", { "aria-label": "查看教学周", value: week, onChange: (e) => setWeek(Number(e.currentTarget.value)) }, /* @__PURE__ */ h("option", { value: "0" }, "全学期总览"), teachingWeeks(plan.weeks).map((week2) => /* @__PURE__ */ h("option", { value: week2, key: week2 }, "第 ", week2, " 周"))))), /* @__PURE__ */ h("div", { class: "zoom-controls" }, /* @__PURE__ */ h("label", null, "课表缩放", /* @__PURE__ */ h("input", { type: "range", "aria-label": "课表缩放", min: "70", max: "160", step: "10", value: zoom, onInput: (e) => setZoom(Number(e.currentTarget.value)) }), /* @__PURE__ */ h("output", null, zoom, "%")), /* @__PURE__ */ h("button", { class: "text-button", onClick: () => setZoom(100) }, "适应窗口"), /* @__PURE__ */ h("span", { class: "enrollment-summary", "aria-label": "选课状态图例" }, /* @__PURE__ */ h("span", { class: "status-legend-item", title: "实色背景、实线边框" }, /* @__PURE__ */ h("i", { class: "legend-swatch enrolled", "aria-hidden": "true" }), "已选上 ", result.fixed.length, " 门"), /* @__PURE__ */ h("span", { class: "status-legend-item", title: "浅色背景、虚线边框" }, /* @__PURE__ */ h("i", { class: "legend-swatch draft", "aria-hidden": "true" }), "未选上 ", sections.length - result.fixed.length, " 门"), hiddenCount > 0 && /* @__PURE__ */ h("span", null, "已隐藏 ", hiddenCount, " 门（仍计冲突）"))), /* @__PURE__ */ h(Timetable, { sections, fixed: fixedKeys, hidden, week, conflicts: review.conflicts, zoom }), /* @__PURE__ */ h("dialog", { class: "review-dialog", ref: reviewDialog, "aria-labelledby": "review-title" }, /* @__PURE__ */ h("div", { class: "dialog-heading" }, /* @__PURE__ */ h("h3", { id: "review-title" }, "方案 ", index + 1, " · 课程提醒"), /* @__PURE__ */ h("button", { class: "button ghost", onClick: () => reviewDialog.current.close() }, "关闭")), /* @__PURE__ */ h(ConflictRules, { review, semester }), !!warnings.length && /* @__PURE__ */ h("section", { class: "alert warning" }, /* @__PURE__ */ h("h4", null, warnings.length, " 项课程安排待核对"), /* @__PURE__ */ h("ul", null, warnings.map((warning, i) => /* @__PURE__ */ h("li", { key: i }, warning)))), sections.some((s) => !s.meetings.length) && /* @__PURE__ */ h("div", { class: "alert warning" }, /* @__PURE__ */ h("strong", null, "尚未放入时间格的课程"), /* @__PURE__ */ h("ul", null, sections.filter((s) => !s.meetings.length).map((s) => /* @__PURE__ */ h("li", { key: sectionKey(s) }, /* @__PURE__ */ h("a", { href: s.url, target: "_blank", rel: "noopener" }, sectionLabel(s)), " · ", s.rawTime || "时间待定"))))))))));
  }

  // src/storage.ts
  function createStore(semester) {
    const key = `thu-course-planner:v1:${semester}`;
    const listeners = /* @__PURE__ */ new Set();
    let current = false ? JSON.parse(localStorage.getItem(key) || "null") || emptyPlan() : GM_getValue(key, emptyPlan());
    const notify = () => listeners.forEach((fn) => fn());
    if (false) {
      window.addEventListener("storage", (event) => {
        if (event.key === key) {
          current = JSON.parse(event.newValue || "null") || emptyPlan();
          notify();
        }
      });
    } else {
      GM_addValueChangeListener(key, (_key, _previous, next, remote) => {
        if (remote) {
          current = next;
          notify();
        }
      });
    }
    return {
      get: () => current,
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      update(change) {
        current = false ? JSON.parse(localStorage.getItem(key) || "null") || emptyPlan() : GM_getValue(key, emptyPlan());
        current = change(current);
        if (false) localStorage.setItem(key, JSON.stringify(current));
        else GM_setValue(key, current);
        notify();
      }
    };
  }

  // src/style.css
  var style_default = `:host {
  all: initial;
  display: block;
  color: #262b28;
  font: 14px/1.65 Arial, "Microsoft YaHei", sans-serif;
  color-scheme: light;
  --line: #cfd4d0;
  --muted: #626b65;
  --accent: #285d3d;
  --mono: Consolas, "SFMono-Regular", "Microsoft YaHei", monospace;
}
* { box-sizing: border-box; }
h1, h2, h3, h4, p { margin: 0; }
h2, h3 { font-size: 15px; }
a { color: var(--accent); text-underline-offset: 3px; }
a:hover { color: #143e25; }
button, input, select { font: inherit; }
button, summary { cursor: pointer; }
button { line-height: 1.4; }
button:disabled { opacity: .5; cursor: default; }
button:focus-visible, a:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible { outline: 2px solid #356947; outline-offset: 2px; }
input[type=checkbox] { accent-color: var(--accent); width: 16px; height: 16px; margin: 3px 0 0; flex: none; }
select, input[type=number] { border: 1px solid #b5bdb7; border-radius: 2px; padding: 4px 6px; background: #fff; color: #262b28; }
select { max-width: 100%; }
fieldset { border: 0; padding: 0; margin: 0; }
small { font-size: 12px; }
.planner { background: #fff; border: 1px solid var(--line); text-align: left; min-width: 320px; }
.planner.planning { height: calc(100dvh - 16px); display: flex; flex-direction: column; overflow: hidden; }
.toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 20px; padding: 8px 16px; min-height: 46px; background: #f1f3f1; border-bottom: 1px solid var(--line); }
.toolbar, .tabs { flex: none; }
.toolbar h1 { font: 600 16px/1.5 var(--mono); white-space: nowrap; color: #25382b; }
.prompt { color: #38754c; }
.semester, .wish-total { font-size: 13px; color: #4e5851; }
.wish-total { font-variant-numeric: tabular-nums; }
.preview-tag { font: 12px var(--mono); color: #69736c; }
.toolbar-action { margin-left: auto; }
.button { display: inline-flex; align-items: center; justify-content: center; border: 1px solid #a8afa9; border-radius: 2px; padding: 5px 11px; font-size: 13px; text-decoration: none; white-space: nowrap; }
.primary { background: #285d3d; border-color: #285d3d; color: #fff; }
.primary:hover { background: #1e492e; color: #fff; }
.ghost { background: #f8f9f8; color: #304938; }
.ghost:hover { background: #eaf0eb; }
.full { width: 100%; }
.text-button { border: 0; background: none; color: #506055; padding: 2px 4px; text-decoration: underline; text-underline-offset: 3px; font-size: 12px; }
.catalog-note { padding: 5px 16px; color: var(--muted); font-size: 12px; }
.tabs { display: flex; align-items: center; gap: 5px; padding: 7px 16px 0; border-bottom: 1px solid var(--line); background: #fafbfa; }
.tabs button { margin-bottom: -1px; padding: 6px 13px; border: 1px solid transparent; color: #5e6961; background: none; font-size: 13px; }
.tabs .selected { border-color: var(--line); border-bottom-color: #fff; background: #fff; color: #234c32; font-weight: 600; }
.tabs > span { margin-left: auto; padding-bottom: 6px; font-size: 12px; color: var(--muted); }
.workspace { display: grid; grid-template-columns: 280px minmax(0, 1fr); flex: 1; min-height: 0; gap: 20px; width: 100%; max-width: 1760px; margin: 0 auto; padding: 12px 16px; }
.sidebar { min-width: 0; min-height: 0; overflow: auto; border-right: 1px solid var(--line); padding-right: 16px; scrollbar-gutter: stable; }
.main-panel { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.main-panel > [aria-live] { flex: none; max-height: 110px; overflow: auto; }
.section-title { display: flex; align-items: baseline; gap: 8px; margin-bottom: 9px; }
.section-title h2, .panel-title { font-size: 15px; }
.panel-title { margin: 0 0 10px; }
.count { color: #56665b; font: 13px var(--mono); }
.count::before { content: '['; }
.count::after { content: ']'; }
.wish { padding: 6px 0; border-bottom: 1px solid #dde1dd; }
.wish:first-child { padding-top: 0; }
.course-group > summary { padding: 6px 0; color: #283d2e; }
.single-teacher { display: block; margin: 3px 0 0 18px; color: #59645d; font-size: 13px; font-weight: 400; }
.enrollment-status { display: inline-block; flex: none; padding: 0 4px; border: 1px solid #a9b6ad; border-radius: 2px; font-size: 10px; line-height: 1.5; white-space: nowrap; }
.enrollment-status.enrolled { background: #e8f1e9; border-color: #7a9881; color: #285437; }
.enrollment-status.unselected { background: #fafafa; border-style: dashed; color: #59615b; }
.enrollment-status.unknown { background: #fff9ea; color: #795722; }
.wish-status { display: flex; align-items: center; gap: 8px; margin: 3px 0 0 18px; color: var(--muted); }
.course-group > summary::marker, .teacher-group > summary::marker { color: #607b67; }
.group-title { display: inline-flex; align-items: baseline; justify-content: space-between; gap: 8px; width: calc(100% - 18px); vertical-align: top; }
.group-title strong { font-size: 14px; overflow-wrap: anywhere; }
.group-title small { color: var(--muted); white-space: nowrap; font-size: 11px; font-weight: 400; }
.wish-tools { display: flex; align-items: center; justify-content: space-between; margin-top: 5px; font-size: 12px; }
.wish .text-button { flex: none; }
.teacher-group { margin: 3px 0; }
.teacher-group > summary { padding: 5px 0; }
.teacher-group .group-title strong { font-size: 13px; }
.teacher-sections { padding-left: 14px; padding-bottom: 5px; }
.meta { font-size: 12px; color: var(--muted); margin: 5px 0 8px; }
.section-choice { display: flex; gap: 8px; padding: 6px; border-left: 2px solid transparent; margin-top: 3px; cursor: pointer; }
.section-choice.checked { background: #f1f5f1; border-left-color: #6a8973; }
.section-choice strong { display: block; font-size: 13px; font-weight: 600; }
.section-choice small { display: block; color: #59645d; line-height: 1.6; }
.section-choice .attention { color: #896228; }
.fixed-section { margin-top: 20px; }
.fixed-list { padding-left: 18px; font-size: 13px; }
.fixed-section details { margin: 10px 0; font-size: 13px; }
.fixed-section .button { margin-top: 8px; }
.empty-wishes { padding: 12px 0; }
.empty-wishes p { margin-bottom: 10px; color: var(--muted); }
.inline-note { background: #edf2ed; padding: 6px; font-size: 12px; }
.inline-error { margin-top: 8px; font-size: 12px; color: #a03535; }
.preferences { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 8px; border: 1px solid var(--line); background: #f7f8f6; }
.preferences > label { display: flex; align-items: center; gap: 7px; font-size: 13px; }
.preferences .primary { margin-left: auto; }
.check-label { white-space: nowrap; }
.weeks-input { width: 58px; }
.preference-help { margin-top: 18px; font-size: 12px; color: #59665d; }
.preference-help p { margin-top: 7px; max-width: 850px; }
.alert { padding: 10px 12px; margin: 12px 0; font-size: 13px; border: 1px solid; border-radius: 2px; }
.alert ul { margin-bottom: 0; padding-left: 20px; }
.error { color: #9b3232; border-color: #dbb3ad; background: #fff5f3; }
.warning { color: #795722; border-color: #ddd1b0; background: #fffdf5; }
.working { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; color: #34533e; background: #f1f6f1; border-color: #b7c8bb; }
.status { margin: 10px 0; color: var(--muted); font-size: 12px; }
.welcome { padding: 28px 14px; margin-top: 14px; border-top: 1px dashed var(--line); }
.welcome h3 { margin-bottom: 8px; font-size: 15px; }
.welcome p { color: #525f56; }
.welcome small { display: block; margin-top: 12px; color: var(--muted); }
.results, .no-solution { margin-top: 10px; }
.results { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.no-solution h3 { margin-bottom: 8px; }
.results-heading { display: flex; flex: none; align-items: center; justify-content: space-between; gap: 12px; }
.results-heading h3 { font-size: 16px; }
.result-total { color: #677369; font: 13px var(--mono); font-weight: 400; }
.metrics { display: flex; gap: 18px; color: #5d6860; font-size: 12px; }
.metrics b { color: #2e4a37; font: 15px var(--mono); }
.result-controls { display: flex; flex: none; align-items: center; flex-wrap: wrap; gap: 7px 12px; margin: 7px 0; }
.result-controls label { display: flex; align-items: center; gap: 6px; font-size: 13px; }
.week-picker { margin-left: auto; }
.pager { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #526157; }
.pager input { width: 66px; }
.pager .button { padding: 4px 9px; }
.solution-picker { position: relative; font-size: 12px; }
.course-visibility { position: relative; font-size: 12px; }
.visibility-menu { position: absolute; right: 0; top: calc(100% + 5px); z-index: 4; width: min(360px, 65vw); max-height: min(380px, 55dvh); overflow: auto; border: 1px solid var(--line); padding: 10px; background: #fff; }
.visibility-actions { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
.result-controls .visibility-choice { display: flex; align-items: start; gap: 8px; padding: 7px 0; border-top: 1px solid #e5e8e5; cursor: pointer; }
.visibility-choice > span:not(.enrollment-status) { flex: 1; min-width: 0; }
.visibility-choice strong, .visibility-choice small { display: block; overflow-wrap: anywhere; }
.visibility-choice small { color: var(--muted); }
.solution-menu { position: absolute; left: 0; top: calc(100% + 5px); z-index: 3; width: min(460px, 55vw); max-height: 320px; overflow: auto; border: 1px solid var(--line); padding: 10px; background: #fff; }
.solution-strip { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; }
.solution-strip button { flex: none; display: flex; flex-direction: column; gap: 3px; min-width: 128px; padding: 7px 10px; border: 1px solid #ccd3cc; border-radius: 2px; background: #fff; text-align: left; color: #526156; }
.solution-strip .active { border-color: #4c775a; background: #edf4ed; }
.solution-strip strong { font-size: 13px; color: #2d4c36; }
.solution-strip small { font-size: 12px; }
.conflict-tag { color: #a04638; }
.review-button { padding: 4px 7px; font-size: 12px; border: 1px solid #b9c9bc; border-radius: 2px; background: #f2f7f1; color: #356b46; }
.review-button.has-conflicts { color: #923f30; border-color: #d3afa1; background: #fff5ee; }
.review-dialog { width: min(760px, 90vw); max-height: 85dvh; overflow: auto; border: 1px solid #a9b4ac; border-radius: 2px; padding: 16px; color: #262b28; background: #fff; }
.review-dialog::backdrop { background: #17291b55; }
.dialog-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
.zoom-controls { display: flex; flex: none; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 7px; color: var(--muted); font-size: 12px; }
.zoom-controls label { display: flex; align-items: center; gap: 6px; }
.zoom-controls input { width: 95px; accent-color: var(--accent); }
.zoom-controls output { min-width: 35px; font-variant-numeric: tabular-nums; }
.zoom-controls > span { margin-left: auto; font-size: 11px; }
.enrollment-summary, .status-legend-item { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 5px; }
.enrollment-summary { column-gap: 12px; }
.legend-swatch { display: inline-block; width: 21px; height: 14px; border: 2px solid; --ink: #365e45; --surface: #eaf3ee; }
.rule-panel { border: 1px solid #d9c7a8; border-left: 3px solid #a27839; padding: 10px 12px; margin-bottom: 12px; background: #fffdf7; color: #6e5127; font-size: 13px; }
.rule-panel h4 { font-size: 14px; margin-bottom: 6px; }
.rule-panel p { margin: 7px 0; }
.rule-panel details { margin-top: 8px; }
.rule-panel li { margin: 8px 0; }
.rule-notice { padding: 6px 9px; border-left: 2px solid #b85c48; background: #fff3ee; color: #963e30; }
.conflicts { display: grid; gap: 8px; margin-top: 10px; }
.conflict { display: flex; flex-direction: column; gap: 3px; border-left: 2px solid #b87861; padding: 8px 12px; background: #fff8f3; font-size: 13px; }
.conflict small { color: #8f4b39; }
.clear-status { margin-bottom: 10px; color: #356b46; font-size: 13px; }
.table-scroll { flex: 1; min-height: 0; overflow: auto; border: 1px solid #c9d0c9; }
.timetable { display: grid; grid-template-columns: calc(54px * var(--schedule-zoom)) repeat(7,minmax(0,1fr)); grid-template-rows: calc(28px * var(--schedule-zoom)) repeat(6,minmax(0,1fr)); background: #fff; font-size: calc(12px * var(--schedule-zoom)); }
.timetable thead, .timetable tbody, .timetable tr { display: contents; }
.timetable th, .timetable td { position: relative; min-width: 0; min-height: 0; border-right: 1px solid #dde2dd; border-bottom: 1px solid #dde2dd; padding: 3px; overflow: hidden; }
.timetable th:last-child, .timetable td:last-child { border-right: 0; }
.timetable tr:last-child td, .timetable tr:last-child th { border-bottom: 0; }
.timetable thead th { display: flex; align-items: center; justify-content: center; background: #eef1ed; color: #48594c; font-weight: 400; }
.timetable tbody th { display: flex; flex-direction: column; justify-content: center; align-items: center; padding: 2px; background: #f8f9f6; color: #69736c; font: calc(10px * var(--schedule-zoom))/1.4 var(--mono); }
.timetable tbody th b { display: block; margin-bottom: 3px; color: #465b4c; font-size: calc(12px * var(--schedule-zoom)); font-weight: 400; }
.timetable tbody th span { display: block; }
.cell-events { display: flex; flex-direction: column; gap: 2px; height: 100%; min-height: 0; }
.course { display: flex; flex: 1; min-height: 0; flex-direction: column; padding: 1px 4px; overflow: hidden; border: 2px solid; text-decoration: none; line-height: 1.2; }
.course:hover { outline: 1px solid var(--ink); }
.course.enrolled-course, .legend-swatch.enrolled { background: var(--ink); border-color: var(--ink); color: #fff; }
.course.draft-course, .legend-swatch.draft { background: var(--surface); border-color: var(--ink); border-style: dashed; color: var(--ink); }
.course.enrolled-course .enrollment-status { background: transparent; color: #fff; border-color: #ffffff99; }
.course-title { display: flex; flex: none; align-items: start; gap: 3px; }
.course .course-title strong { min-width: 0; flex: 1; }
.course .enrollment-status { font-size: calc(9px * var(--schedule-zoom)); padding: 0 2px; }
.course strong { flex: none; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; font-size: calc(12px * var(--schedule-zoom)); }
.course span, .course small { flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: calc(11px * var(--schedule-zoom)); }
.course small { margin-top: 1px; font-size: calc(10px * var(--schedule-zoom)); }
.multiple .course { padding: 0 3px; border-width: 1px; }
.multiple .course strong { -webkit-line-clamp: 1; }
.multiple .course strong, .multiple .course > span { font-size: calc(10px * var(--schedule-zoom)); line-height: 1.2; }
.multiple .course small { display: none; }
.plum { --surface: #f1edf4; --accent: #a893b2; --ink: #654f70; }
.teal { --surface: #eaf3ee; --accent: #7b9e88; --ink: #365e45; }
.blue { --surface: #edf1f6; --accent: #8a9fb7; --ink: #405b79; }
.amber { --surface: #f8f1e5; --accent: #b7a171; --ink: #78602e; }
.rose { --surface: #f6edee; --accent: #b68e94; --ink: #874e57; }
.olive { --surface: #f0f2e6; --accent: #9ba578; --ink: #5d6d38; }
.timetable .clash-cell { background: #fff4ef; box-shadow: inset 0 0 0 1px #bf7c64; }
.clash-marker { position: absolute; right: 2px; top: 0; z-index: 1; padding: 0 3px; background: #a03d30; color: white; font-size: 10px; font-weight: 700; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
.spinner { width: 12px; height: 12px; border: 2px solid #bacabe; border-top-color: #356947; border-radius: 50%; animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media(max-width:1100px) {
  .workspace { grid-template-columns: 240px minmax(0,1fr); gap: 14px; padding: 10px; }
  .sidebar { padding-right: 14px; }
  .metrics { gap: 10px; }
}
@media(max-width:780px) {
  .toolbar { gap: 7px 14px; padding: 8px 12px; }
  .toolbar h1 { font-size: 15px; }
  .semester { width: auto; }
  .toolbar-action { margin-left: 0; }
  .tabs { padding-left: 10px; }
  .tabs > span { display: none; }
  .workspace { grid-template-columns: 180px minmax(0,1fr); gap: 10px; }
  .sidebar { padding-right: 8px; }
  .group-title { flex-direction: column; gap: 0; }
  .zoom-controls > span { margin-left: 0; }
  .preferences .primary { margin-left: 0; }
  .results-heading { align-items: start; }
  .metrics { flex-wrap: wrap; justify-content: end; gap: 4px 10px; }
}
@media(prefers-reduced-motion:reduce) { .spinner { animation: none; } }\r
`;

  // src/main.tsx
  var page = readPageContext(document, new URL(location.href));
  if (page && !document.getElementById("thu-course-planner")) {
    const { semester, mode } = page;
    const store = createStore(semester);
    const source = new CourseSource(semester);
    const originalElements = Array.from(document.body.children).filter((e) => e instanceof HTMLElement && !["SCRIPT", "STYLE", "LINK"].includes(e.tagName));
    const originalVisibility = new Map(originalElements.map((e) => [e, e.hidden]));
    const host = document.createElement("div");
    host.id = "thu-course-planner";
    host.style.cssText = "display:block;width:100%;text-align:left;";
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = document.createElement("style");
    sheet.textContent = style_default;
    shadow.append(sheet);
    const mount = document.createElement("div");
    shadow.append(mount);
    document.body.prepend(host);
    const showOriginal = (visible) => originalElements.forEach((e) => {
      e.hidden = visible ? !!originalVisibility.get(e) : true;
    });
    render(/* @__PURE__ */ h(App, { ...{ semester, store, source, showOriginal, mode } }), mount);
    if (mode === "catalog") {
      const table = offeringTable(document);
      if (table) mountCatalogActions(table, store, semester, new URL(location.href));
    }
  }
})();
