import { DAYS, PERIODS, type Meeting, type PreparedSection, type Section } from './model';

function weekNumbers(label: string, termWeeks: number): number[] | null {
  let text = label.replace(/第|\s/g, '');
  const odd = text.includes('单');
  const even = text.includes('双');
  if (odd && even) return null;
  text = text.replace(/[单双]/g, '').replace(/周/g, '');
  if (text === '全' || !text) text = `1-${termWeeks}`;
  if (text === '前八' || text === '前8') text = '1-8';
  if (text === '后八' || text === '后8') text = '9-16';
  if (!/^\d+(?:-\d+)?(?:[,、]\d+(?:-\d+)?)*$/.test(text)) return null;
  const weeks = new Set<number>();
  for (const piece of text.split(/[,、]/)) {
    const [first, last = first] = piece.split('-').map(Number);
    if (first < 1 || last > 30 || last < first) return null;
    for (let week = first; week <= last; week++) {
      if ((!odd || week % 2 === 1) && (!even || week % 2 === 0)) weeks.add(week);
    }
  }
  return weeks.size ? [...weeks].sort((a, b) => a - b) : null;
}

export function parseTime(raw: string, termWeeks = 16): { meetings: Meeting[]; warnings: string[] } {
  const text = raw.replace(/（/g, '(').replace(/）/g, ')').replace(/[－—–~～]/g, '-').replace(/\s/g, '');
  const meetings: Meeting[] = [];
  const warnings: string[] = [];
  if (!text) return { meetings, warnings: ['开课信息尚未提供上课时间'] };
  const pattern = /([1-7])-([1-6])\(([^()]+)\)/g;
  const remainder = text.replace(pattern, (whole, day, period, label) => {
    const weeks = weekNumbers(label, termWeeks);
    if (!weeks) warnings.push(`请核对周次：${whole}`);
    else {
      meetings.push({ day: Number(day), period: Number(period), weeks, label });
      if (weeks.some(w => w > termWeeks)) warnings.push(`时间包含第 ${Math.max(...weeks)} 周，请调整教学周数后重新计算`);
    }
    return '';
  }).replace(/[,，;；、]/g, '');
  if (remainder) warnings.push(`请核对未识别的时间：${remainder}`);
  return { meetings, warnings };
}

export function prepare(section: Section, termWeeks = 16): PreparedSection {
  const { meetings, warnings } = parseTime(section.rawTime, termWeeks);
  const occupancy = new Array<number>(42).fill(0);
  for (const meeting of meetings) {
    const index = (meeting.day - 1) * 6 + meeting.period - 1;
    for (const week of meeting.weeks) occupancy[index] |= 1 << (week - 1);
  }
  if (section.secondary) warnings.push('这门课涉及二级选课，请核对关联班次');
  if (section.labUrl) warnings.push('这门课有实验信息，请核对实验时间');
  return { ...section, meetings, occupancy, warnings };
}

export function teachingWeeks(count: number): number[] {
  const weeks: number[] = [];
  for (let week = 1; week <= count; week++) weeks.push(week);
  return weeks;
}

export function overlap(a: PreparedSection, b: PreparedSection) {
  const collisions: { day: number; period: number; weeks: number[] }[] = [];
  for (let i = 0; i < 42; i++) {
    const mask = a.occupancy[i] & b.occupancy[i];
    if (!mask) continue;
    const weeks = teachingWeeks(30).filter(w => mask & (1 << (w - 1)));
    collisions.push({ day: Math.floor(i / 6) + 1, period: i % 6 + 1, weeks });
  }
  return collisions;
}

export function weeksLabel(weeks: number[]): string {
  const ranges: string[] = [];
  for (let i = 0; i < weeks.length; i++) {
    const first = weeks[i];
    while (i + 1 < weeks.length && weeks[i + 1] === weeks[i] + 1) i++;
    ranges.push(first === weeks[i] ? `${first}` : `${first}–${weeks[i]}`);
  }
  return `第 ${ranges.join('、')} 周`;
}

export function readableTime(raw: string, termWeeks = 16): string {
  const parsed = parseTime(raw, termWeeks);
  if (parsed.warnings.length || !parsed.meetings.length) return raw || '时间待定';
  return parsed.meetings.map(m => `${DAYS[m.day - 1]} ${PERIODS[m.period - 1][0]}–${PERIODS[m.period - 1][1]}（${m.label}）`).join('；');
}
