import { h, render } from 'preact';
import { App } from '../../src/ui';
import type { CourseSource } from '../../src/catalog';
import type { SavedPlan, Section } from '../../src/model';
import styles from '../../src/style.css';

// Two synthetic courses produce 5 × 6 schedules without reading personal data.
const semester = '2026-2027-2';
const groups = [5, 6].map((count, group) => Array.from({ length: count }, (_, index): Section => ({
  semester, code: `9000000${group + 1}`, seq: String(index + 1),
  name: `方案列表验收课程${group + 1}`, teacher: `示例教师${index + 1}`, credits: '2',
  rawTime: `${group + 1}-${index + 1}(全周)`, notes: '', secondary: false, labUrl: '', url: '#',
})));
let plan: SavedPlan = {
  version: 1, weeks: 16, preferences: { earlyFirst: false, distribution: 'original' },
  wishes: groups.map(sections => ({ code: sections[0].code, name: sections[0].name, sections, chosen: sections.map(s => s.seq) })),
};
const listeners = new Set<() => void>();
const store = {
  get: () => plan,
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  update(change: (current: SavedPlan) => SavedPlan) { plan = change(plan); listeners.forEach(listener => listener()); },
};
const source = {
  clear() {},
  async enrolled() { return []; },
  async offerings(code: string) { return groups.find(sections => sections[0].code === code) || []; },
} as unknown as CourseSource;
const shadow = document.querySelector('#app')!.attachShadow({ mode: 'open' });
const sheet = document.createElement('style');
sheet.textContent = styles;
const mount = document.createElement('div');
shadow.append(sheet, mount);
render(<App semester={semester} mode="calendar" store={store} source={source} showOriginal={() => {}} />, mount);
