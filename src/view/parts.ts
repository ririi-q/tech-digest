import { asOf, dayLabel } from '../lib/content.ts';
import { esc, inline } from '../lib/markdown.ts';
import type { Item, NotedRepo, Site, Tag } from '../lib/types.ts';
import { html } from './html.ts';

export const ALL: Tag = { id: 'all', name: 'すべて', icon: 'layers', color: '#2f7dd1' };
export const REPOS: Tag = { id: 'repos', name: 'リポジトリ', icon: 'github', color: '#3a4048' };

const mark = (t: Tag) => {
  if (t.icon) return `<svg viewBox="0 0 24 24"><use href="/i/${t.icon}.svg#i"/></svg>`;
  const letter = t.letter || t.name;
  return `<b${letter.length > 1 ? ' class="w"' : ''}>${esc(letter)}</b>`;
};

export const icon = (t: Tag) => `<span class="ic" style="--c:${t.color}" aria-hidden="true">${mark(t)}</span>`;

const number = (n: number) => n.toLocaleString('ja-JP');

const counts = (i: Item) =>
  i.counts.length > 0 && `<span class="n">${i.counts.map((c) => `<span title="${c.name}">${c.short} ${number(c.value)}</span>`).join('')}</span>`;

export const tagLinks = (i: Item, inList = false) =>
  `<p class="tags">${i.tags.map((t) => `<a${t.id === 'action' ? ' class="hot"' : ''} href="/t/${t.id}/">${esc(t.name)}</a>`).join('')}${(inList && counts(i)) || ''}</p>`;

export const action = (i: Item) =>
  i.action && `<dl class="todo"><dt>対象</dt><dd>${inline(i.action.target)}</dd><dt>対応</dt><dd>${inline(i.action.todo)}</dd></dl>`;

export const reactions = (i: Item) =>
  i.counts.length > 0 &&
  `<span>反響：${i.counts.map((c) => `<a href="${esc(c.url)}" target="_blank" rel="noopener">${c.name} ${number(c.value)}</a>`).join('、')}（${asOf(i.counts[0].date, i.date)}）</span>`;

export const repoList = (list: NotedRepo[]) => html`
  <ol class="repos">
    ${list.map(
      (r) => html`
        <li>
          <div>
            <h3><a href="https://github.com/${esc(r.name)}" target="_blank" rel="noopener">${esc(r.name)}</a></h3>
            <p>${esc(r.note)}</p>
          </div>
          <p class="n"><span title="星">★ ${number(r.stars)}</span><span>${esc(r.language)}</span></p>
        </li>`,
    )}
  </ol>`;

const card = (i: Item, lead = false) => html`
  <article${lead && ' class="lead"'} style="--c:${i.face.color}">
    ${icon(i.face)}
    <div>
      <h3><a href="${i.url}">${inline(i.title)}</a></h3>
      ${action(i) || `<p class="sum">${inline(i.summary)}</p>`}
      ${tagLinks(i, true)}
    </div>
  </article>`;

export const days = (site: Site, items: Item[], { lead = false } = {}) =>
  [...Map.groupBy(items, (i) => i.date)]
    .map(
      ([date, list], n) => html`
        <section>
          <h2 data-day="${date}"><a href="/${date}/">${dayLabel(date, site.latest)}</a></h2>
          ${list.map((i, at) => card(i, lead && !n && !at))}
        </section>`,
    )
    .join('');
