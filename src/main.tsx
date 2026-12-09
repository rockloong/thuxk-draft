import { h, render } from 'preact';
import { CourseSource, offeringTable } from './catalog';
import { mountCatalogActions } from './catalog-actions';
import { readPageContext } from './page';
import { App } from './ui';
import { createStore } from './storage';
import styles from './style.css';

const page = readPageContext(document, new URL(location.href));

if (page && !document.getElementById('thu-course-planner')) {
  const { semester, mode } = page;
  const store = createStore(semester);
  const source = new CourseSource(semester);
  const originalElements = Array.from(document.body.children).filter((e): e is HTMLElement => e instanceof HTMLElement && !['SCRIPT', 'STYLE', 'LINK'].includes(e.tagName));
  const originalVisibility = new Map(originalElements.map(e => [e, e.hidden]));
  const host = document.createElement('div');
  host.id = 'thu-course-planner';
  host.style.cssText = 'display:block;width:100%;text-align:left;';
  const shadow = host.attachShadow({ mode: 'open' });
  const sheet = document.createElement('style');
  sheet.textContent = styles;
  shadow.append(sheet);
  const mount = document.createElement('div');
  shadow.append(mount);
  document.body.prepend(host);
  const showOriginal = (visible: boolean) => originalElements.forEach(e => { e.hidden = visible ? !!originalVisibility.get(e) : true; });
  render(<App {...{ semester, store, source, showOriginal, mode }} />, mount);

  if (mode === 'catalog') {
    const table = offeringTable(document);
    if (table) mountCatalogActions(table, store, semester, new URL(location.href));
  }
}
