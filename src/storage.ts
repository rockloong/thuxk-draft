import { emptyPlan, type SavedPlan } from './model';

export function createStore(semester: string) {
  const key = `thu-course-planner:v1:${semester}`;
  const listeners = new Set<() => void>();
  let current: SavedPlan = __PREVIEW__
    ? JSON.parse(localStorage.getItem(key) || 'null') || emptyPlan()
    : GM_getValue(key, emptyPlan());
  const notify = () => listeners.forEach(fn => fn());
  if (__PREVIEW__) {
    window.addEventListener('storage', event => {
      if (event.key === key) { current = JSON.parse(event.newValue || 'null') || emptyPlan(); notify(); }
    });
  } else {
    GM_addValueChangeListener(key, (_key, _previous, next, remote) => {
      if (remote) { current = next as SavedPlan; notify(); }
    });
  }
  return {
    get: () => current,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    update(change: (plan: SavedPlan) => SavedPlan) {
      // Read the latest value so adding a course in another tab preserves existing choices.
      current = __PREVIEW__ ? JSON.parse(localStorage.getItem(key) || 'null') || emptyPlan() : GM_getValue(key, emptyPlan());
      current = change(current);
      if (__PREVIEW__) localStorage.setItem(key, JSON.stringify(current));
      else GM_setValue(key, current);
      notify();
    },
  };
}

export type PlanStore = ReturnType<typeof createStore>;
