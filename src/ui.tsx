import { h, Fragment } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CourseSource } from './catalog';
import { calendarUrl, catalogUrl, DAYS, PERIODS, sectionKey, sectionLabel, semesterLabel, type Conflict, type PreparedSection, type SavedPlan, type Section, type Solution, type SolverInput, type SolverMessage } from './model';
import type { PlanStore } from './storage';
import { prepare, readableTime, teachingWeeks, weeksLabel } from './time';
import { POLICY_SOURCES, reviewConflicts, type ConflictReview } from './policy';

interface Props { semester: string; mode: 'catalog' | 'calendar'; store: PlanStore; source: CourseSource; showOriginal: (show: boolean) => void }
interface Results extends SolverInput { solutions: Solution[] }

function EnrollmentStatus({ enrolled, section, loading = false }: { enrolled: boolean | null; section?: Section; loading?: boolean }) {
  return <span class={`enrollment-status ${enrolled === null ? 'unknown' : enrolled ? 'enrolled' : 'unselected'}`}>{enrolled === null ? (loading ? '读取中' : '待核对') : enrolled ? section?.registration?.label || '系统记录' : '仅心愿'}</span>;
}

function teacherGroups(sections: Section[]) {
  const groups = new Map<string, Section[]>();
  for (const section of sections) {
    const teacher = section.teacher.trim() || '教师待定';
    const group = groups.get(teacher);
    if (group) group.push(section);
    else groups.set(teacher, [section]);
  }
  return [...groups];
}

function usePlan(store: PlanStore) {
  const [plan, setPlan] = useState(store.get());
  useEffect(() => store.subscribe(() => setPlan(store.get())), [store]);
  return plan;
}

function Timetable({ sections, fixed, hidden, week, conflicts, zoom, hideWeekends, onHide }: { sections: PreparedSection[]; fixed: Set<string>; hidden: Set<string>; week: number; conflicts: Conflict[]; zoom: number; hideWeekends: boolean; onHide: (code: string) => void }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hovered, setHovered] = useState('');
  const [focused, setFocused] = useState('');
  const highlighted = hovered || focused;
  const days = hideWeekends ? DAYS.slice(0, 5) : DAYS;
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(viewport.current!);
    return () => observer.disconnect();
  }, []);
  const cellWidth = Math.max(0, (size.width * zoom / 100 - 55 * zoom / 100) / days.length);
  return <div class="table-scroll" ref={viewport} onMouseLeave={() => setHovered('')}><table class="timetable" style={{ width: size.width ? Math.floor(size.width * zoom / 100) : '100%', height: size.height ? Math.floor(size.height * zoom / 100) : '100%', '--schedule-zoom': zoom / 100, '--day-count': days.length }} aria-label={week ? `第 ${week} 周拟排课表` : '全学期拟排课表'}>
    <thead><tr><th scope="col">时间</th>{days.map(day => <th scope="col" key={day}>{day}</th>)}</tr></thead>
    <tbody>{PERIODS.map((period, index) => <tr key={period[0]}>
      <th scope="row"><b>{index + 1}</b><span>{period[0]}</span><span>{period[1]}</span></th>
      {days.map((_, day) => {
        const clashes = conflicts.filter(c => c.day === day + 1 && c.period === index + 1 && (!week || c.weeks.includes(week)));
        const entries = sections.filter(section => !hidden.has(section.code)).flatMap(section => section.meetings.filter(meeting => meeting.day === day + 1 && meeting.period === index + 1 && (!week || meeting.weeks.includes(week))).map(meeting => ({ section, meeting })));
        const stacked = entries.length > 1;
        const direction = day < days.length / 2 ? 1 : -1;
        const available = direction === 1 ? (days.length - day - 1) * cellWidth : day * cellWidth;
        const spread = stacked ? Math.min(cellWidth + 5, available / (entries.length - 1)) : 0;
        return <td key={day} class={`${clashes.length ? 'clash-cell' : ''} ${stacked ? 'has-stack' : ''}`} aria-label={clashes.length ? '时间冲突' : undefined}>
        {!!clashes.length && <span class="clash-marker" title={`该时段有课程冲突${clashes.some(c => hidden.has(c.left.code) || hidden.has(c.right.code)) ? '，含隐藏课程' : ''}`}>!</span>}
        <div class={`cell-events ${stacked ? 'stacked' : ''}`} style={{ '--stack-span': `${spread * Math.max(0, entries.length - 1)}px`, '--stack-left': direction === -1 ? `${-spread * (entries.length - 1)}px` : '0px' }} aria-label={stacked ? `同一时间格有 ${entries.length} 门课程，移入或聚焦展开` : undefined}>
          {entries.map(({ section, meeting }, i) => {
            const recorded = fixed.has(sectionKey(section));
            const status = recorded ? section.registration?.label || '系统记录' : '仅心愿';
            return <div class={`course ${recorded ? 'enrolled-course' : 'draft-course'} ${highlighted && highlighted !== section.code ? 'muted-course' : ''}`} key={`${sectionKey(section)}-${i}`} data-course-code={section.code} style={{ '--layer': Math.min(i, 2), '--order': i, '--fan-x': `${direction * i * spread}px` }} onMouseEnter={() => setHovered(section.code)} onMouseLeave={() => setHovered('')} onFocusCapture={() => setFocused(section.code)} onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(''); }}>
              <a class="course-link" href={section.url} target="_blank" rel="noopener" aria-label={`${sectionLabel(section)} · ${status}`} title={`${sectionLabel(section)}\n${DAYS[day]} ${period[0]}–${period[1]} · ${weeksLabel(meeting.weeks)}\n${status}\n点击查看开课信息`}>
                <strong>{section.name}</strong><span>{section.teacher || '教师待定'} · {section.seq} 班</span>
                {!week && <small>{weeksLabel(meeting.weeks)}</small>}
              </a>
              <button class="course-hide" aria-label={`在课表中隐藏${section.name}`} title="从课表隐藏，仍参与排课" onClick={() => { setHovered(''); setFocused(''); onHide(section.code); }}>×</button>
            </div>;
          })}
          {stacked && <span class="stack-count" aria-hidden="true">{entries.length} 门</span>}
        </div>
      </td>; })}
    </tr>)}</tbody>
  </table></div>;
}

function ConflictRules({ review, semester }: { review: ConflictReview; semester: string }) {
  if (!review.conflicts.length) return <p class="clear-status">已知时段无冲突</p>;
  return <section class="rule-panel" aria-label="冲突选课提醒">
    <h4>{review.notices.length ? '有冲突 · 请核对自修条件' : '有冲突 · 需申请审批'}</h4>
    <p>请在特殊原因补选期间提交申请，任课教师和开课院系两级审批通过后才能选入。此处保留拟排方案，审批结果需在学校系统确认。 <a href={POLICY_SOURCES.enrollment} target="_blank" rel="noopener">选课管理办法第四条 ↗</a></p>
    {review.notices.map((notice, i) => <p class="rule-notice" key={i}>{notice.text} <a href={notice.source} target="_blank" rel="noopener">规则原文 ↗</a></p>)}
    <details open><summary>查看冲突时段与规则依据</summary>
      <div class="conflicts">{review.conflicts.map((conflict, i) => <article class="conflict" key={i}>
        <strong><a href={conflict.left.url} target="_blank" rel="noopener">{sectionLabel(conflict.left)}</a></strong>
        <span>与 <a href={conflict.right.url} target="_blank" rel="noopener">{sectionLabel(conflict.right)}</a></span>
        <small>{DAYS[conflict.day - 1]} {PERIODS[conflict.period - 1][0]}–{PERIODS[conflict.period - 1][1]} · {weeksLabel(conflict.weeks)}重叠</small>
      </article>)}</div>
      <ul>
        <li>局部冲突可经任课教师同意后，自修其中一门的冲突部分。整门课程自修另有平均学分绩点 3.3 以上、教师同意和所在院系教学负责人批准等条件。</li>
        <li>思政、体育、实验、实践、军事理论与技能训练、课程设计、综合论文训练不在自修申请范围内。开课表没有完整的课程类型字段，请对照课程信息确认。<a href={POLICY_SOURCES.selfStudy} target="_blank" rel="noopener">学籍管理规定第十八条 ↗</a></li>
        <li>本科生及研究生体育课、苏世民书院课程、MBA 课程和部分网上不选课的课程，不开放网上补选申请。<a href={POLICY_SOURCES.guide} target="_blank" rel="noopener">本科生学习指南 5.9 ↗</a></li>
      </ul>
      {semester === '2026-2027-2' && <p>本学期特殊原因补选申请时间：2027 年 3 月 1 日 13:00 至 3 月 5 日 12:00。<a href={POLICY_SOURCES.spring2027} target="_blank" rel="noopener">Info 本学期通知 ↗</a></p>}
      <p class="meta">依据截至 2026-12-06 已核对的校方资料。已查资料未给出统一的冲突比例或门数上限，页面保留教师和院系审批要求。</p>
    </details>
  </section>;
}

export function App({ semester, mode, store, source, showOriginal }: Props) {
  const plan = usePlan(store);
  // Course choices and teaching weeks determine which schedules to compute.
  const wishesKey = JSON.stringify(plan.wishes);
  const [view, setView] = useState<'plan' | 'official'>('plan');
  const [fixed, setFixed] = useState<Section[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ found: 0, visited: 0 });
  const [result, setResult] = useState<Results | null>(null);
  const [index, setIndex] = useState(0);
  const [week, setWeek] = useState(0);
  const [zoom, setZoom] = useState(100);
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const workerRef = useRef<{ worker: Worker; url: string } | null>(null);
  const stopWorker = () => {
    if (workerRef.current) {
      workerRef.current.worker.terminate();
      URL.revokeObjectURL(workerRef.current.url);
      workerRef.current = null;
    }
  };

  async function refresh() {
    stopWorker(); setBusy(false); setResult(null); setLoading(true); setError(''); setNotice(''); setFixed(null);
    source.clear();
    try {
      const selected = await source.enrolled();
      const refreshed = new Map<string, Section[]>();
      for (const wish of store.get().wishes) refreshed.set(wish.code, await source.offerings(wish.code));
      store.update(current => ({ ...current, wishes: current.wishes.map(w => ({ ...w, sections: refreshed.get(w.code) || w.sections })) }));
      setFixed(selected);
      setNotice(`已读取 ${selected.length} 门系统课程记录，开课信息已更新。`);
    } catch (failure) { setError(failure instanceof Error ? failure.message : '读取失败，请刷新重试。'); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    if (mode === 'calendar') void refresh();
    return () => stopWorker();
  }, []);
  useEffect(() => { if (mode === 'calendar') showOriginal(view === 'official'); }, [view]);
  useEffect(() => {
    stopWorker(); setBusy(false); setResult(null); setIndex(0); setWeek(0);
  }, [wishesKey, plan.weeks]);

  const fixedCodes = new Set((fixed || []).map(s => s.code));
  const listByCode = new Map(plan.wishes.map(wish => [wish.code, wish]));
  for (const section of fixed || []) {
    if (!listByCode.has(section.code)) listByCode.set(section.code, { code: section.code, name: section.name, sections: [section], chosen: [section.seq] });
  }
  const listedWishes = [...listByCode.values()].sort((a, b) => Number(fixedCodes.has(b.code)) - Number(fixedCodes.has(a.code)));
  const activeWishes = plan.wishes.filter(w => !fixedCodes.has(w.code));
  const missing = activeWishes.filter(w => !w.sections.some(s => w.chosen.includes(s.seq)));
  const stale = activeWishes.filter(w => w.chosen.some(seq => !w.sections.some(s => s.seq === seq)));

  function generate() {
    if (!fixed || missing.length || stale.length || loading || busy) return;
    stopWorker(); setError(''); setNotice(''); setIndex(0); setResult(null); setProgress({ found: 0, visited: 0 });
    const input: SolverInput = {
      groups: activeWishes.map(w => w.sections.filter(s => w.chosen.includes(s.seq)).map(s => prepare(s, plan.weeks))),
      fixed: fixed.map(s => prepare(s, plan.weeks)), weeks: plan.weeks,
    };
    const solutions: Solution[] = [];
    try {
      const url = URL.createObjectURL(new Blob([__WORKER_SOURCE__], { type: 'text/javascript' }));
      const worker = new Worker(url);
      workerRef.current = { worker, url };
      setBusy(true);
      worker.onmessage = (event: MessageEvent<SolverMessage>) => {
        const message = event.data;
        if (message.type === 'solutions') solutions.push(...message.solutions);
        if (message.type === 'progress') setProgress({ visited: message.visited, found: message.found });
        if (message.type === 'done') {
          setResult({ ...input, solutions });
          setBusy(false); stopWorker();
        }
        if (message.type === 'error') { setError(message.message); setBusy(false); stopWorker(); }
      };
      worker.onerror = () => { setError('计算线程未能运行。请刷新页面后重试。'); setBusy(false); stopWorker(); };
      worker.postMessage(input);
    } catch (failure) {
      stopWorker(); setBusy(false);
      setError(`无法开始计算：${failure instanceof Error ? failure.message : '请刷新页面后重试'}`);
    }
  }

  useEffect(() => {
    // Rebuild schedules from saved wishes after the current semester's enrolment data loads.
    if (fixed && !loading && (plan.wishes.length || fixed.length)) generate();
  }, [fixed]);

  const sorted = useMemo(() => {
    if (!result) return [];
    const { earlyFirst, distribution } = plan.preferences;
    return [...result.solutions].sort((a, b) => {
      if (!!a.conflictPairs !== !!b.conflictPairs) return a.conflictPairs ? 1 : -1;
      if (earlyFirst && a.early !== b.early) return a.early - b.early;
      return distribution === 'original' ? 0 : distribution === 'compact' ? b.variance - a.variance : a.variance - b.variance;
    });
  }, [result, plan.preferences.earlyFirst, plan.preferences.distribution]);
  useEffect(() => setIndex(0), [plan.preferences.earlyFirst, plan.preferences.distribution]);
  const current = sorted[index];
  const sections = current && result ? [...result.fixed, ...current.choices.map((choice, group) => result.groups[group][choice])] : [];
  const hidden = new Set(plan.hiddenCourseCodes || []);
  const hiddenCount = sections.filter(s => hidden.has(s.code)).length;
  const fixedKeys = new Set((result?.fixed || []).map(sectionKey));
  const recordedLabels = [...new Set((result?.fixed || []).map(s => s.registration?.label || '系统记录'))];
  const weekendCount = new Set(sections.filter(s => !hidden.has(s.code) && s.meetings.some(m => m.day > 5 && (!week || m.weeks.includes(week)))).map(s => s.code)).size;
  const setCourseVisible = (code: string, visible: boolean) => store.update(p => ({
    ...p, hiddenCourseCodes: visible ? (p.hiddenCourseCodes || []).filter(c => c !== code) : [...new Set([...(p.hiddenCourseCodes || []), code])],
  }));
  const review = reviewConflicts(sections, plan.weeks);
  const conflictFreeCount = result?.solutions.filter(s => s.conflictPairs === 0).length ?? 0;
  const warnings = sections.flatMap(s => s.warnings.map(w => `${sectionLabel(s)}：${w}`));
  const updatePreferences = (change: Partial<SavedPlan['preferences']>) => store.update(p => ({ ...p, preferences: { ...p.preferences, ...change } }));

  return <section class={`planner ${mode} ${mode === 'calendar' && view === 'plan' ? 'planning' : ''}`} aria-label="THUxk Draft">
    <header class="toolbar">
      <h1>THUxk <span class="brand-draft">Draft</span></h1>
      <span class="semester">{semesterLabel(semester)}</span>
      <span class="wish-total">心愿：{plan.wishes.length} 门</span>
      {__PREVIEW__ && <span class="preview-tag">本地预览</span>}
      <a class="button ghost toolbar-action" href={mode === 'catalog' ? calendarUrl(semester) : catalogUrl(semester)} target="_blank" rel="noopener">{mode === 'catalog' ? '拟排课表' : '开课信息'}</a>
    </header>

    {mode === 'catalog' ? <p class="catalog-note">在课程行右侧加入或取消心愿，进入“拟排课表”比较各班次安排。</p> : <>
      <nav class="tabs" aria-label="课表视图">
        <button class={view === 'plan' ? 'selected' : ''} aria-pressed={view === 'plan'} onClick={() => setView('plan')}>拟排方案</button>
        <button class={view === 'official' ? 'selected' : ''} aria-pressed={view === 'official'} onClick={() => setView('official')}>学校原课表</button>
        <span>心愿按学期保存在本机</span>
      </nav>
      {view === 'plan' && <main class="workspace">
        <aside class="sidebar">
          <div class="section-title"><h2>课程清单</h2><span class="count">{listedWishes.length}</span></div>
          {!listedWishes.length && <div class="empty-wishes"><p>从开课信息中加入想上的课程。</p><a class="button primary" href={catalogUrl(semester)} target="_blank" rel="noopener">去选课程</a></div>}
          <div class="wish-list">{listedWishes.map(wish => <article class={`wish ${hidden.has(wish.code) ? 'hidden-wish' : ''}`} key={wish.code}><details class="course-group">
            <summary><span class="group-title"><strong>{wish.name}</strong></span></summary>
            <div class="wish-status"><EnrollmentStatus enrolled={fixed === null ? null : fixedCodes.has(wish.code)} section={fixed?.find(s => s.code === wish.code)} loading={loading} />{hidden.has(wish.code) && <small>课表已隐藏</small>}</div>
            <div class="wish-tools"><a href={catalogUrl(semester, wish.code)} target="_blank" rel="noopener" aria-label={`查看${wish.name}的开课信息`}>开课信息</a><button class="text-button visibility-toggle" aria-label={`${hidden.has(wish.code) ? '显示' : '隐藏'}课表中的${wish.name}`} aria-pressed={hidden.has(wish.code)} onClick={() => setCourseVisible(wish.code, hidden.has(wish.code))}>{hidden.has(wish.code) ? '显示课程' : '隐藏课程'}</button>{plan.wishes.some(w => w.code === wish.code) && <button class="text-button" aria-label={`移除心愿 ${wish.name}`} onClick={() => store.update(p => ({ ...p, wishes: p.wishes.filter(w => w.code !== wish.code) }))}>移出心愿</button>}</div>
            {fixedCodes.has(wish.code) ? <div class="registered-details">{fixed?.filter(s => s.code === wish.code).map(s => <p class="meta" key={sectionKey(s)}><strong>{s.teacher || '教师待定'} · {s.seq} 班</strong><br />{readableTime(s.rawTime, plan.weeks)}{s.registration?.preference && <><br />{s.registration.preference}</>}</p>)}<p class="inline-note">排课沿用系统登记的班次。报名、候补和选课结果在学校系统确认。</p></div> : <>
            <p class="meta">{wish.code} · 候选 {wish.sections.filter(s => wish.chosen.includes(s.seq)).length} / {wish.sections.length} 班</p>
            {wish.sections.length === 1 && <span class="single-teacher">{wish.sections[0].teacher.trim() || '教师待定'} · {wish.sections[0].seq} 班</span>}
            <fieldset><legend class="sr-only">{wish.name}的候选教学班</legend>
              {teacherGroups(wish.sections).map(([teacher, sections]) => <details class="teacher-group" key={teacher}>
                <summary><span class="group-title"><strong>{teacher}</strong><small>候选 {sections.filter(s => wish.chosen.includes(s.seq)).length} / {sections.length} 班</small></span></summary>
                <div class="teacher-sections">{sections.map(section => <label class={`section-choice ${wish.chosen.includes(section.seq) ? 'checked' : ''}`} key={section.seq}>
                <input type="checkbox" checked={wish.chosen.includes(section.seq)} aria-label={`${teacher} · ${section.seq} 班 · ${readableTime(section.rawTime, plan.weeks)}`} onChange={event => {
                  const checked = event.currentTarget.checked;
                  store.update(p => ({ ...p, wishes: p.wishes.map(w => w.code === wish.code ? { ...w, chosen: checked ? [...w.chosen, section.seq] : w.chosen.filter(seq => seq !== section.seq) } : w) }));
                }} />
                <span><strong>{section.seq} 班</strong><small>{readableTime(section.rawTime, plan.weeks)}</small>{(section.secondary || section.labUrl) && <small class="attention">有{section.secondary ? '二级课' : '实验'}信息待核对</small>}</span>
              </label>)}</div></details>)}
            </fieldset>
            {wish.chosen.some(seq => !wish.sections.some(s => s.seq === seq)) && <div class="inline-error">原选班次已不在查询结果中。<button class="text-button" onClick={() => store.update(p => ({ ...p, wishes: p.wishes.map(w => w.code === wish.code ? { ...w, chosen: w.chosen.filter(seq => w.sections.some(s => s.seq === seq)) } : w) }))}>移除失效班次</button></div>}</>}
          </details></article>)}</div>

          <section class="fixed-section">
            <p class="meta">{fixed ? `学校记录 ${fixed.length} 门，排在心愿课程前面。` : loading ? '正在读取学校课程记录。' : '学校记录待核对，请刷新重试。'}</p>
            <button class="button ghost full" disabled={loading || busy} onClick={refresh}>{loading ? '正在读取课程…' : '刷新学校课程信息'}</button>
            <details class="registration-help"><summary>预选、候补与选课结果</summary><p>预选是报名。报名人数超过容量时，学校在预选结束后抽签；候补需要等待递补。系统列表中的记录不等于最终选课结果。</p><a href={POLICY_SOURCES.enrollment} target="_blank" rel="noopener">选课管理办法</a>{semester === '2026-2027-2' && <> · <a href={POLICY_SOURCES.spring2027} target="_blank" rel="noopener">本学期安排</a></>}</details>
          </section>
<details class="preference-help"><summary>排序与周次说明</summary><p>已知时段无冲突的方案排在前面。两组各自按早八和课量偏好排序，所有方案均保留。早八按全学期占用早八时段的次数计算。课量分布按每周每日占用时长的方差计算，再取全学期平均值。方差大更集中，方差小更平均。重叠时段在这两项指标中只计一次。</p><p>全周、单双周按教学周数展开。前八周为第 1–8 周，后八周为第 9–16 周。默认 16 周，请按本学期安排调整。</p></details>
        </aside>

        <div class="main-panel">
          <h2 class="sr-only">拟排课表</h2>
          <section class="preferences" aria-label="排课偏好">
            <label class="check-label"><input type="checkbox" checked={plan.preferences.earlyFirst} onChange={e => updatePreferences({ earlyFirst: e.currentTarget.checked })} />早八少的优先</label>
            <label>课量分布<select value={plan.preferences.distribution} onChange={e => updatePreferences({ distribution: e.currentTarget.value as SavedPlan['preferences']['distribution'] })}><option value="compact">更集中</option><option value="balanced">更平均</option><option value="original">保持生成顺序</option></select></label>
            <label>教学周数<input class="weeks-input" aria-label="教学周数" type="number" min="1" max="30" value={plan.weeks} onChange={e => { const weeks = Number(e.currentTarget.value); if (Number.isInteger(weeks) && weeks >= 1 && weeks <= 30) store.update(p => ({ ...p, weeks })); }} /></label>
            <button class="button primary" disabled={loading || busy || fixed === null || !!missing.length || !!stale.length || (!plan.wishes.length && !fixed?.length)} onClick={generate}>{busy ? '正在计算…' : '生成全部方案'}</button>
          </section>

          <div aria-live="polite">
            {error && <div class="alert error" role="alert">{error}</div>}
            {notice && <div class="status">{notice}</div>}
            {!!missing.length && <div class="alert warning">请为{missing.map(w => `《${w.name}》`).join('、')}勾选至少一个教学班。</div>}
            {busy && <div class="alert working"><span class="spinner" />已找到 {progress.found.toLocaleString()} 个方案，正在继续枚举。<button class="text-button" onClick={() => { stopWorker(); setBusy(false); setNotice('计算已停止。重新生成可枚举全部方案。'); }}>停止计算</button></div>}
          </div>

          {!result && !busy && <div class="welcome"><h3>{plan.wishes.length ? '尚未生成方案' : '暂无心愿课程'}</h3><p>{plan.wishes.length ? '确认左侧的教学班，点击“生成全部方案”。' : '在开课信息中加入心愿，再回到这里排课。'}</p><small>心愿和偏好保存在本机，选课仍在学校系统完成。</small></div>}

          {result && !sorted.length && <section class="no-solution"><h3>当前没有教学班组合</h3><p>请为每门心愿课程选择至少一个教学班。</p></section>}

          {current && result && <section class="results">
            <div class="results-heading"><h3>方案 {index + 1} <span class="result-total">/ {sorted.length.toLocaleString()}</span></h3><div class="metrics"><span>早八 <b>{current.early}</b> 次 / 学期</span><span>课量方差 <b>{current.variance.toFixed(2)}</b></span></div></div>
            <div class="result-controls"><div class="pager"><button class="button ghost" disabled={index === 0} onClick={() => setIndex(i => i - 1)} aria-label="上一个方案">←</button><label>方案<input aria-label="方案编号" type="number" min="1" max={sorted.length} value={index + 1} onChange={e => setIndex(Math.max(0, Math.min(sorted.length - 1, (Number(e.currentTarget.value) || 1) - 1)))} /></label><span>/ {sorted.length.toLocaleString()}</span><button class="button ghost" disabled={index === sorted.length - 1} onClick={() => setIndex(i => i + 1)} aria-label="下一个方案">→</button></div>
              <details class="solution-picker"><summary>方案列表</summary><div class="solution-menu"><p class="meta">已知时段无冲突 {conflictFreeCount.toLocaleString()} 个 · 有冲突 {(sorted.length - conflictFreeCount).toLocaleString()} 个</p><div class="solution-strip" aria-label="方案列表">{sorted.map((s, n) => {
              return <button class={n === index ? 'active' : ''} aria-pressed={n === index} key={n} onClick={event => { setIndex(n); event.currentTarget.closest('details')!.open = false; }}><strong>方案 {n + 1}</strong><small class={s.conflictPairs ? 'conflict-tag' : ''}>{s.conflictPairs ? `${s.conflictPairs} 对课程冲突` : '已知时段无冲突'}</small><small>早八 {s.early} 次 · 方差 {s.variance.toFixed(2)}</small></button>;
            })}</div></div></details>
              <button class={`review-button ${review.conflicts.length ? 'has-conflicts' : ''}`} onClick={() => reviewDialog.current!.showModal()}>{review.conflicts.length ? `${current.conflictPairs} 对冲突 · 核对条件` : '已知时段无冲突'}{warnings.length ? ` · ${warnings.length} 项待核对` : ''}</button>
              <details class="course-visibility"><summary>课程显示（{sections.length - hiddenCount}/{sections.length}）</summary><div class="visibility-menu">
                <p class="meta">勾选要显示的课程。隐藏课程仍参与排课和冲突判断。</p>
                <div class="visibility-actions"><button class="text-button" disabled={!result.fixed.length} onClick={() => store.update(p => ({ ...p, hiddenCourseCodes: [...new Set([...(p.hiddenCourseCodes || []), ...result.fixed.map(s => s.code)])] }))}>隐藏系统记录的课程</button><button class="text-button" onClick={() => store.update(p => ({ ...p, hiddenCourseCodes: [] }))}>全部显示</button></div>
                <div class="visibility-list">{sections.map(s => <label class="visibility-choice" key={sectionKey(s)}>
                  <input type="checkbox" checked={!hidden.has(s.code)} aria-label={`在课表中显示${s.name}`} onChange={e => setCourseVisible(s.code, e.currentTarget.checked)} />
                  <span><strong>{s.name}</strong><small>{s.teacher || '教师待定'} · {s.seq} 班</small></span><EnrollmentStatus enrolled={fixedKeys.has(sectionKey(s))} section={s} />
                </label>)}</div>
              </div></details>
              <label class="week-picker">查看<select aria-label="查看教学周" value={week} onChange={e => setWeek(Number(e.currentTarget.value))}><option value="0">全学期总览</option>{teachingWeeks(plan.weeks).map(week => <option value={week} key={week}>第 {week} 周</option>)}</select></label></div>
            <div class="zoom-controls"><label>课表缩放<input type="range" aria-label="课表缩放" min="70" max="160" step="10" value={zoom} onInput={e => setZoom(Number(e.currentTarget.value))} /><output>{zoom}%</output></label><button class="text-button" onClick={() => setZoom(100)}>适应窗口</button><label class="weekend-toggle"><input type="checkbox" checked={!plan.hideWeekends} onChange={e => store.update(p => ({ ...p, hideWeekends: !e.currentTarget.checked }))} />显示周末</label><span class="enrollment-summary" aria-label="选课状态图例"><span class="status-legend-item" title="杏色底：学校系统中的记录，状态详见课程"><i class="legend-swatch enrolled" aria-hidden="true" />{recordedLabels.length === 1 ? recordedLabels[0] : '系统记录'} {result.fixed.length} 门</span><span class="status-legend-item" title="浅灰底：仅加入本机心愿"><i class="legend-swatch draft" aria-hidden="true" />仅心愿 {sections.length - result.fixed.length} 门</span>{hiddenCount > 0 && <span>已隐藏 {hiddenCount} 门</span>}{plan.hideWeekends && weekendCount > 0 && <span>周末 {weekendCount} 门未显示</span>}</span></div>
            <Timetable sections={sections} fixed={fixedKeys} hidden={hidden} week={week} conflicts={review.conflicts} zoom={zoom} hideWeekends={!!plan.hideWeekends} onHide={code => setCourseVisible(code, false)} />
            <dialog class="review-dialog" ref={reviewDialog} aria-labelledby="review-title"><div class="dialog-heading"><h3 id="review-title">方案 {index + 1} · 课程提醒</h3><button class="button ghost" onClick={() => reviewDialog.current!.close()}>关闭</button></div>
              <ConflictRules review={review} semester={semester} />
              {!!warnings.length && <section class="alert warning"><h4>{warnings.length} 项课程安排待核对</h4><ul>{warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></section>}
              {sections.some(s => !s.meetings.length) && <div class="alert warning"><strong>尚未放入时间格的课程</strong><ul>{sections.filter(s => !s.meetings.length).map(s => <li key={sectionKey(s)}><a href={s.url} target="_blank" rel="noopener">{sectionLabel(s)}</a> · {s.rawTime || '时间待定'}</li>)}</ul></div>}
            </dialog>
          </section>}
        </div>
      </main>}
    </>}
  </section>;
}
