import { dayLabel } from '../lib/content.ts';
import { esc, inline } from '../lib/markdown.ts';
import type { Item, Site, Tag } from '../lib/types.ts';
import { html } from './html.ts';

const mark = (t: Tag) => {
  if (t.icon) return `<svg viewBox="0 0 24 24"><use href="/i/${t.icon}.svg#i"/></svg>`;
  const letter = t.letter || '“';
  return `<b${letter.length > 1 ? ' class="w"' : ''}>${esc(letter)}</b>`;
};

export const icon = (t: Tag) => `<span class="ic${t.ink ? ' k' : ''}" style="--c:${t.color}" aria-hidden="true">${mark(t)}</span>`;

const artwork = (t: Tag) => `<span class="art" style="--c:${t.color}" aria-hidden="true">${mark(t)}</span>`;

export const tagLinks = (i: Item) =>
  `<p class="tags">${i.tags.map((t) => `<a${t.id === 'action' ? ' class="hot"' : ''} href="/t/${t.id}/">${esc(t.name)}</a>`).join('')}</p>`;

export const action = (i: Item) =>
  i.action && `<dl class="todo"><dt>対象</dt><dd>${inline(i.action.target)}</dd><dt>対応</dt><dd>${inline(i.action.todo)}</dd></dl>`;

const card = (i: Item, lead = false) => html`
  <article${lead && ' class="lead"'} style="--c:${i.face.color}">
    ${lead ? artwork(i.face) : icon(i.face)}
    <div>
      <h3><a href="${i.url}">${inline(i.title)}</a></h3>
      ${action(i) || `<p class="sum">${inline(i.summary)}</p>`}
      ${tagLinks(i)}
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
