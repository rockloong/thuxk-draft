import { h, render } from 'preact';
import { App } from '../../src/ui';
import type { CourseSource } from '../../src/catalog';
import type { SavedPlan, Section } from '../../src/model';
import { createStore } from '../../src/storage';
import styles from '../../src/style.css';

// Synthetic courses cover all 30 schedules and enrolled-course visibility.
const semester = '2026-2027-2';
const scenario = new URLSearchParams(location.search).get('scenario') || 'solutions';
const appearance = ['appearance', 'interactions'].includes(scenario);
const groups = appearance ? [
  ['34100453', '机器学习', '龙明盛', '2-2(全周)'],
  ['30430153', '数学物理方程', '汪忠', '2-2(全周)'],
  ['20740124', '数据结构与算法', '邓俊辉', '4-6(全周),2-3(全周)'],
].map(([code, name, teacher, rawTime]): Section[] => [{ semester, code, name, teacher, rawTime, seq: '0', credits: '3', notes: '', secondary: false, labUrl: '', url: '#' }]) : [5, 6].map((count, group) => Array.from({ length: count }, (_, index): Section => ({
  semester, code: `9000000${group + 1}`, seq: String(index + 1),
  name: `方案列表验收课程${group + 1}`, teacher: `示例教师${index + 1}`, credits: '2',
  rawTime: `${group + 1}-${index + 1}(全周)`, notes: '', secondary: false, labUrl: '', url: '#',
})));
// The appearance preview simulates enrolment; it does not read a school account.
const enrolled: Section = appearance ? { ...groups[2][0] } : { ...groups[0][0], code: '90000003', name: '预选课程验收样例', teacher: '示例教师', rawTime: '1-1(全周),1-2(全周),1-3(全周),1-4(全周),1-5(全周)' };
if (scenario === 'interactions') {
  for (const [code, name, rawTime] of [
    ['90010001', '周末课程样例', '6-2(全周),7-3(全周)'],
    ['90010002', '冲突课程甲', '5-2(全周)'],
    ['90010003', '冲突课程乙', '5-2(全周)'],
  ]) groups.push([{ ...groups[0][0], code, name, rawTime, teacher: '示例教师' }]);
}
enrolled.registration = { status: 'preselected', label: '已预选', preference: '第一志愿' };
const enrolledOptions = appearance ? [enrolled] : [enrolled, { ...enrolled, seq: '2', teacher: '另一位教师', rawTime: '3-2(全周)' }];
const plan: SavedPlan = {
  version: 1, weeks: 16, preferences: { earlyFirst: false, distribution: 'original' },
  wishes: groups.map(sections => ({ code: sections[0].code, name: sections[0].name, sections, chosen: sections.map(s => s.seq) })),
};
if (scenario === 'enrolled') plan.wishes.push({ code: enrolled.code, name: enrolled.name, sections: enrolledOptions, chosen: ['2'] });
if (scenario === 'fixed-only') plan.wishes = [];
const fixtureSemester = `fixture-${scenario}`;
const initialized = localStorage.getItem(`thu-course-planner:v1:${fixtureSemester}`) !== null;
const store = createStore(fixtureSemester);
if (!initialized) store.update(() => plan);
const source = {
  clear() {},
  async enrolled() {
    if (scenario === 'error') throw new Error('模拟已选列表读取失败');
    return ['enrolled', 'fixed-only', 'appearance', 'interactions'].includes(scenario) ? [enrolled] : [];
  },
  async offerings(code: string) { return code === enrolled.code ? enrolledOptions : groups.find(sections => sections[0].code === code) || []; },
} as unknown as CourseSource;
const shadow = document.querySelector('#app')!.attachShadow({ mode: 'open' });
const sheet = document.createElement('style');
sheet.textContent = styles;
const mount = document.createElement('div');
shadow.append(sheet, mount);
render(<App semester={semester} mode="calendar" store={store} source={source} showOriginal={() => {}} />, mount);
