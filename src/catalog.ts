import { catalogUrl, sectionKey, type Section } from './model';

export function cellText(cell: Element | undefined | null): string {
  if (!cell) return '';
  return (cell.getAttribute('title') || cell.querySelector('[title]')?.getAttribute('title') || cell.textContent || '').trim();
}

export const tableRows = (table: HTMLTableElement) => Array.from(table.querySelectorAll('tr')).filter(row => row.closest('table') === table);
export const rowCells = (row: HTMLTableRowElement) => Array.from(row.querySelectorAll<HTMLTableCellElement>(':scope > td, :scope > th'));

export function offeringTable(doc: Document): HTMLTableElement | undefined {
  return Array.from(doc.querySelectorAll('table')).find(table => {
    const row = tableRows(table)[0];
    const header = row ? rowCells(row) : [];
    return cellText(header[1]) === '课程号' && cellText(header[2]) === '课序号' && cellText(header[10]) === '上课时间';
  });
}

export function offeringRows(table: HTMLTableElement, semester: string, origin: string): { row: HTMLTableRowElement; section: Section }[] {
  const offerings: { row: HTMLTableRowElement; section: Section }[] = [];
  for (const row of tableRows(table).slice(1)) {
    const c = rowCells(row);
    if (c.length < 19 || !/^\d+$/.test(cellText(c[1]))) continue;
    const code = cellText(c[1]);
    const seq = cellText(c[2]);
    const lab = c[15].querySelector<HTMLAnchorElement>('a[href]')?.getAttribute('href');
    offerings.push({ row, section: { semester, code, seq, name: cellText(c[3]), teacher: cellText(c[5]), credits: cellText(c[4]), rawTime: cellText(c[10]), notes: cellText(c[11]), secondary: cellText(c[14]) === '是', labUrl: lab ? new URL(lab, origin).href : '', url: catalogUrl(semester, code, seq, origin) } });
  }
  return offerings;
}

export function readCatalog(doc: Document, semester: string, origin: string): { sections: Section[]; pages: number; currentPage: number; total: number } {
  const table = offeringTable(doc);
  if (!table) throw new Error('未读到开课信息表。请在选课系统重新登录后重试。');
  const sections = offeringRows(table, semester, origin).map(entry => entry.section);
  const pages = Number(doc.body.textContent?.match(/共\s*(\d+)\s*页/)?.[1] || 1);
  const currentPage = Number(doc.body.textContent?.match(/第\s*(\d+)\s*页/)?.[1] || 1);
  const total = Number(doc.body.textContent?.match(/共\s*(\d+)\s*条/)?.[1] ?? sections.length);
  return { sections, pages, currentPage, total };
}

export function readSelected(doc: Document): Pick<Section, 'code' | 'seq' | 'registration'>[] {
  const table = Array.from(doc.querySelectorAll('table')).find(t => {
    const row = tableRows(t)[0];
    const cells = row ? rowCells(row) : [];
    return cells && cellText(cells[2]) === '课程名' && cellText(cells[3]) === '课程号' && cellText(cells[4]) === '课序号';
  });
  if (!table) throw new Error('未读到学校课程列表。请打开“一级课表”确认登录状态，再刷新课程信息。');
  const header = rowCells(tableRows(table)[0]).map(cellText);
  const preferenceIndex = header.indexOf('选课志愿');
  const statusIndex = header.indexOf('选课状态');
  return tableRows(table).slice(1).map(rowCells).filter(c => c.length >= 16 && /^\d+$/.test(cellText(c[3])))
    .map(c => {
      const preference = preferenceIndex >= 0 ? cellText(c[preferenceIndex]) : '';
      const stateCell = statusIndex >= 0 ? c[statusIndex] : undefined;
      const rawStatus = cellText(stateCell) || stateCell?.querySelector('img[alt]')?.getAttribute('alt')?.trim() || '';
      const status: NonNullable<Section['registration']>['status'] = preferenceIndex >= 0 ? 'preselected'
        : /候补|候选|Waiting\s*List|\bWL\b/i.test(rawStatus) ? 'waitlisted'
        : /^(?:选中|已选中|中签|已中签|选课成功)$/.test(rawStatus) ? 'confirmed' : 'recorded';
      return { code: cellText(c[3]), seq: cellText(c[4]), registration: { status, label: preferenceIndex >= 0 ? '已预选' : rawStatus || '结果待核对', preference } };
    });
}

export async function fetchDocument(url: string): Promise<Document> {
  const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`查询失败（${response.status}）。请稍后点击刷新。`);
  const bytes = await response.arrayBuffer();
  const declared = response.headers.get('content-type') || '';
  const prefix = new TextDecoder('ascii').decode(bytes.slice(0, 2048));
  const charset = /utf-?8/i.test(declared + prefix) ? 'utf-8' : 'gb18030';
  return new DOMParser().parseFromString(new TextDecoder(charset).decode(bytes), 'text/html');
}

export class CourseSource {
  private cache = new Map<string, Promise<Section[]>>();
  constructor(readonly semester: string, readonly origin = location.origin) {}

  clear() { this.cache.clear(); }

  offerings(code: string): Promise<Section[]> {
    const existing = this.cache.get(code);
    if (existing) return existing;
    const promise = this.loadOfferings(code).catch(error => { this.cache.delete(code); throw error; });
    this.cache.set(code, promise);
    return promise;
  }

  private async loadOfferings(code: string): Promise<Section[]> {
    const url = new URL(catalogUrl(this.semester, code, '', this.origin));
    const first = readCatalog(await fetchDocument(url.href), this.semester, this.origin);
    const sections = first.sections;
    for (let page = 2; page <= first.pages; page++) {
      url.searchParams.set('page', String(page));
      const next = readCatalog(await fetchDocument(url.href), this.semester, this.origin);
      if (next.currentPage !== page || next.sections.some(s => sections.some(known => sectionKey(known) === sectionKey(s)))) throw new Error('开课信息分页未正确切换。请重新查询这门课后重试。');
      sections.push(...next.sections);
    }
    if (sections.some(s => s.code !== code) || sections.length !== first.total) throw new Error('开课查询结果发生变化。请点击刷新，重新读取这门课。');
    return sections;
  }

  async enrolled(): Promise<Section[]> {
    const url = new URL('/xkBks.vxkBksXkbBs.do', this.origin);
    url.searchParams.set('p_xnxq', this.semester);
    const identities = readSelected(await fetchDocument(url.href));
    const sections: Section[] = [];
    for (const identity of identities) {
      const options = await this.offerings(identity.code);
      const section = options.find(s => sectionKey(s) === sectionKey(identity));
      if (!section) throw new Error(`学校记录中的课程 ${identity.code}（${identity.seq} 班）未匹配到开课信息。请先核对该课程。`);
      sections.push({ ...section, registration: identity.registration });
    }
    return sections;
  }
}
