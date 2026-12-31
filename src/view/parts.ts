import { esc, inline, plain } from '../lib/markdown.ts';
import type { Event, Issue, Item, Topic } from '../lib/types.ts';
import { html } from './html.ts';

const mark = (t: Topic) => {
  if (t.icon) return `<svg viewBox="0 0 24 24"><use href="/i/${t.icon}.svg#i"/></svg>`;
  const letter = t.letter || '';
  return `<b${letter.length > 1 ? ' class="w"' : ''}>${esc(letter)}</b>`;
};

export const topicIcon = (t: Topic, size?: number) =>
  `<span class="ic${t.ink ? ' k' : ''}" style="--c:${t.color}${size ? `;--s:${size}px` : ''}" aria-hidden="true">${mark(t)}</span>`;

export const itemIcon = (i: Item) => {
  if (i.topics[0] && !i.isVoice) return topicIcon(i.topics[0]);
  return `<span class="ic p" aria-hidden="true"><b>${esc(i.title.trim()[0].toUpperCase())}</b></span>`;
};

export const artwork = (t: Topic, transition = '') =>
  `<span class="art" style="--c:${t.color}${transition && `;view-transition-name:${transition}-${t.id}`}" aria-hidden="true">${mark(t)}</span>`;

export const itemLabel = (i: Item) => (i.isVoice ? i.status || '発言' : i.topics.map((t) => t.name).join('、'));

export const topicChip = (t: Topic) => `<a class="chip" href="/t/${t.id}/">${topicIcon(t, 24)}${esc(t.name)}</a>`;

export const sourceList = (i: Item) => html`
  <dl class="foot">
    ${i.sources && `<dt>出典</dt><dd>${i.sources}</dd>`}
    ${i.unverified && `<dt>未確認</dt><dd>${inline(i.unverified)}</dd>`}
  </dl>`;

export const row = (i: Item, current?: Item) => html`
  <a class="row" href="${i.url}"${i === current && ' aria-current="page"'}>
    ${itemIcon(i)}<span><span class="t">${inline(i.title)}</span><small>${esc(itemLabel(i))}</small></span>
  </a>`;

export const cover = ({ cover: c }: Issue) => c && `<a class="cover" href="${c.url}" aria-label="${esc(plain(c.title))}">${artwork(c.topic)}</a>`;

export const history = (events: Event[], { current, summary = false }: { current?: Item; summary?: boolean } = {}) => html`
  <ol class="hist">
    ${events.map(({ item, date, text }) => {
      const open = item && item === current;
      const lead = summary && item && !item.isVoice && `<p>${inline(item.summary)}</p>`;
      return html`
        <li${open && ' class="on" aria-current="true"'}>
          <time>${date || '—'}</time>
          ${item && !open ? `<div><a href="${item.url}">${inline(text)}</a>${lead || ''}</div>` : `<span>${inline(text)}</span>`}
        </li>`;
    })}
  </ol>`;

export const axis = (months: number[], corner = '') =>
  `<div class="axis" aria-hidden="true">${corner}${months.map((m) => `<span>${(m % 12) + 1}<i>月</i></span>`).join('')}</div>`;

export const timelineCells = (topic: Topic, events: Event[], months: number[], maxDots: number) => {
  const recent = events.filter((e) => e.at >= months[0]).reverse();
  return months.map((month) => {
    const name = `${(month % 12) + 1}月`;
    const list = recent.filter((e) => Math.floor(e.at) === month);
    const count = `<a class="n" href="/t/${topic.id}/" aria-label="${esc(topic.name)}、${name}、${list.length} 件">${list.length}</a>`;
    const dots = list.map(
      ({ item, text }) =>
        `<a${item ? '' : ' class="e"'} href="${item?.url || `/t/${topic.id}/`}" aria-label="${name}、${esc(plain(text))}"><span class="tip">${inline(text)}</span></a>`,
    );
    return `<span class="m">${list.length > maxDots ? count : dots.join('')}</span>`;
  });
};
