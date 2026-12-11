export interface Section {
  semester: string;
  code: string;
  seq: string;
  name: string;
  teacher: string;
  credits: string;
  rawTime: string;
  notes: string;
  secondary: boolean;
  labUrl: string;
  url: string;
  registration?: {
    status: 'preselected' | 'confirmed' | 'waitlisted' | 'recorded';
    label: string;
    preference: string;
  };
}

export interface Wish {
  code: string;
  name: string;
  sections: Section[];
  chosen: string[];
}

export interface Preferences {
  earlyFirst: boolean;
  distribution: 'compact' | 'balanced' | 'original';
}

export interface SavedPlan {
  version: 1;
  wishes: Wish[];
  preferences: Preferences;
  weeks: number;
  hiddenCourseCodes?: string[];
  hideWeekends?: boolean;
}

export interface Meeting { day: number; period: number; weeks: number[]; label: string }
export interface PreparedSection extends Section {
  meetings: Meeting[];
  occupancy: number[];
  warnings: string[];
}

export interface Solution { choices: number[]; early: number; variance: number; conflictPairs: number }
export interface Conflict { left: PreparedSection; right: PreparedSection; day: number; period: number; weeks: number[] }
export interface SolverInput { groups: PreparedSection[][]; fixed: PreparedSection[]; weeks: number }
export type SolverMessage =
  | { type: 'progress'; visited: number; found: number }
  | { type: 'solutions'; solutions: Solution[] }
  | { type: 'done'; visited: number; count: number }
  | { type: 'error'; message: string };

export const PERIODS = [
  ['08:00', '09:35', 95], ['09:50', '12:15', 145],
  ['13:30', '15:05', 95], ['15:20', '16:55', 95],
  ['17:05', '18:40', 95], ['19:20', '21:45', 145],
] as const;
export const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
export const sectionKey = (s: Pick<Section, 'code' | 'seq'>) => `${s.code}:${s.seq}`;
export const sectionLabel = (s: Section) => `${s.name} · ${s.teacher || '教师待定'} · ${s.seq} 班`;
export const semesterLabel = (s: string) => {
  const [start, end, term] = s.split('-');
  return `${start}—${end} 学年${({ '1': '秋', '2': '春', '3': '夏' } as Record<string, string>)[term] || term}季`;
};

export function emptyPlan(): SavedPlan {
  return { version: 1, wishes: [], weeks: 16, preferences: { earlyFirst: true, distribution: 'compact' } };
}

export function catalogUrl(semester: string, code = '', seq = '', origin = location.origin): string {
  const url = new URL('/xkBks.vxkBksJxjhBs.do', origin);
  url.searchParams.set('m', 'kkxxSearch');
  url.searchParams.set('p_xnxq', semester);
  // The catalogue uses page=-1 to start a new query instead of paging through the previous result.
  url.searchParams.set('page', '-1');
  for (const field of ['p_kcm', 'p_zjjsxm', 'p_kkdwnm', 'p_kcflm', 'p_skxq', 'p_skjc', 'p_xkwzsm', 'p_rxklxm', 'p_kctsm', 'p_ssnj', 'p_bkskyl_ig', 'p_yjskyl_ig']) url.searchParams.set(field, '');
  url.searchParams.set('p_kch', code);
  if (seq) url.hash = `thu-plan-section=${encodeURIComponent(seq)}`;
  return url.href;
}

export function calendarUrl(semester: string, origin = location.origin): string {
  const url = new URL('/xkBks.vxkBksXkbBs.do', origin);
  url.searchParams.set('m', 'kbSearch');
  url.searchParams.set('p_xnxq', semester);
  url.hash = 'thu-plan';
  return url.href;
}
