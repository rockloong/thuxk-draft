import { offeringTable } from './catalog';

export function readPageContext(doc: Document, url: URL): { semester: string; mode: 'catalog' | 'calendar' } | null {
  const field = doc.querySelector<HTMLInputElement | HTMLSelectElement>('[name="p_xnxq"]');
  const semester = field?.value || url.searchParams.get('p_xnxq') || '';
  if (!/^\d{4}-\d{4}-[123]$/.test(semester)) return null;
  // Search and pagination can submit their parameters in the form body.
  if (url.pathname.endsWith('/xkBks.vxkBksJxjhBs.do') && offeringTable(doc)) return { semester, mode: 'catalog' };
  if (url.pathname.endsWith('/xkBks.vxkBksXkbBs.do') && doc.getElementById('a1_1')) return { semester, mode: 'calendar' };
  return null;
}
