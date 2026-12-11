import { h, render } from 'preact';
import { App } from '../../src/ui';
import type { CourseSource } from '../../src/catalog';
import type { SavedPlan, Section } from '../../src/model';
import { createStore } from '../../src/storage';
import styles from '../../src/style.css';

// Synthetic courses cover all 30 schedules and enrolled-course visibility.
const semester = '2026-2027-2';
const scenario = new URLSearchParams(location.search).get('scenario') || 'solutions';
const groups = [5, 6].map((count, group) => Array.from({ length: count }, (_, index): Section => ({
  semester, code: `9000000${group + 1}`, seq: String(index + 1),
  name: `方案列表验收课程${group + 1}`, teacher: `示例教师${index + 1}`, credits: '2',
  rawTime: `${group + 1}-${index + 1}(全周)`, notes: '', secondary: false, labUrl: '', url: '#',
})));
const enrolled: Section = { ...groups[0][0], code: '90000003', name: '已选课程验收样例', teacher: '已选课教师', rawTime: '1-1(全周),1-2(全周),1-3(全周),1-4(全周),1-5(全周)' };
const enrolledOptions = [enrolled, { ...enrolled, seq: '2', teacher: '另一位教师', rawTime: '3-2(全周)' }];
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
    return ['enrolled', 'fixed-only'].includes(scenario) ? [enrolled] : [];
  },
  async offerings(code: string) { return code === enrolled.code ? enrolledOptions : groups.find(sections => sections[0].code === code) || []; },
} as unknown as CourseSource;
const shadow = document.querySelector('#app')!.attachShadow({ mode: 'open' });
const sheet = document.createElement('style');
sheet.textContent = styles;
const mount = document.createElement('div');
shadow.append(sheet, mount);
render(<App semester={semester} mode="calendar" store={store} source={source} showOriginal={() => {}} />, mount);
