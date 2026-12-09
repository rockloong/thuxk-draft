import { offeringRows, tableRows } from './catalog';
import type { SavedPlan, Section } from './model';
import type { PlanStore } from './storage';

export function toggleWish(plan: SavedPlan, section: Section): SavedPlan {
  const wish = plan.wishes.find(w => w.code === section.code);
  if (wish?.chosen.includes(section.seq)) {
    const chosen = wish.chosen.filter(seq => seq !== section.seq);
    return { ...plan, wishes: chosen.length
      ? plan.wishes.map(w => w.code === section.code ? { ...w, chosen } : w)
      : plan.wishes.filter(w => w.code !== section.code) };
  }
  return { ...plan, wishes: wish
    ? plan.wishes.map(w => w.code === section.code ? { ...w,
      sections: [...w.sections.filter(s => s.seq !== section.seq), section],
      chosen: [...w.chosen, section.seq] } : w)
    : [...plan.wishes, { code: section.code, name: section.name, sections: [section], chosen: [section.seq] }] };
}

export function mountCatalogActions(table: HTMLTableElement, store: PlanStore, semester: string, url: URL) {
  const doc = table.ownerDocument;
  const heading = doc.createElement('td');
  heading.textContent = '拟排课';
  tableRows(table)[0].append(heading);
  for (const { row, section } of offeringRows(table, semester, url.origin)) {
    const cell = doc.createElement('td');
    const button = doc.createElement('button');
    button.type = 'button';
    button.style.cssText = 'font:13px/1.5 Arial,"Microsoft YaHei",sans-serif;padding:3px 8px;border:1px solid #a8afa9;border-radius:2px;color:#225b3b;cursor:pointer;white-space:nowrap';
    const update = () => {
      const chosen = !!store.get().wishes.find(w => w.code === section.code)?.chosen.includes(section.seq);
      button.textContent = chosen ? '取消心愿' : '加入心愿';
      button.setAttribute('aria-pressed', String(chosen));
      button.title = chosen ? '取消当前教学班，保留其他已勾选的班次' : '将当前教学班加入心愿';
      button.style.background = chosen ? '#eaf2ed' : '#f7f7f7';
    };
    update();
    store.subscribe(update);
    // Save the visible row so the school's current query and pagination stay intact.
    button.addEventListener('click', () => store.update(plan => toggleWish(plan, section)));
    cell.append(button);
    row.append(cell);
    if (url.hash === `#thu-plan-section=${encodeURIComponent(section.seq)}`) {
      row.style.outline = '2px solid #356947';
      row.scrollIntoView({ block: 'center' });
    }
  }
}
