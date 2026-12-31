import { LIMIT } from '../config.ts';
import { esc } from '../lib/markdown.ts';
import type { Issue, Item, Site, Topic } from '../lib/types.ts';
import { html } from './html.ts';
import { row, topicIcon } from './parts.ts';

const TABS = [
  { path: '', name: '最新', icon: 'M4 6h16M4 12h16M4 18h10' },
  { path: 't/', name: '技術', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z' },
  { path: 'todo/', name: '対応', icon: 'M4 12.5l5 5L20 6.5' },
];

export const RESTORE_SCROLL =
  "{const l=document.querySelector('.list'),k='l-'+l.dataset.key;l.scrollTop=sessionStorage[k]||0;if(l.scrollHeight>l.clientHeight)l.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});addEventListener('pagehide',()=>sessionStorage[k]=l.scrollTop)}";

type Parts = { tab?: string; list: string; listKey: 'news' | 'topics' | 'filter'; main: string; title: string };

export const shell = (site: Site, { tab, list, listKey, main, title }: Parts) => html`
  <a class="skip" href="#main">本文へ移動</a>
  <div class="app">
    <aside>
      <header>
        <a class="name" href="/"><img src="/favicon.svg" width="20" height="20" alt=""><b>${site.info.name}</b><small>${site.info.tagline}</small></a>
        <nav class="tabs" aria-label="画面">
          ${TABS.map(
            (t) =>
              `<a href="/${t.path}"${t.path === tab && ' aria-current="true"'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${t.icon}"/></svg>${t.name}</a>`,
          )}
        </nav>
        <input class="find" type="search" placeholder="検索" aria-label="検索" aria-keyshortcuts="Meta+K Control+K">
      </header>
      <div id="hits"><p role="status"></p><div></div></div>
      <div class="list" data-key="${listKey}">${list}</div>
    </aside>
    <script>${RESTORE_SCROLL}</script>
    <main id="main" tabindex="-1"><div class="col">${main}</div></main>
    <footer>
      <a href="/about/">Claude（AI）が執筆</a>
      <a href="${site.info.repository}/issues/new?title=${encodeURIComponent(`誤りの連絡：${title}`)}">誤りの連絡</a>
      ${site.info.url && '<a href="/feed.xml">RSS</a>'}
    </footer>
  </div>`;

export const issueList = (site: Site, issue: Issue, current?: Item) => {
  const at = site.issues.indexOf(issue);
  const picked = [issue];
  let count = issue.items.length;
  let newer = at - 1;
  let older = at + 1;
  while (count < LIMIT.listItems && (newer >= 0 || older < site.issues.length)) {
    const next = older < site.issues.length ? site.issues[older++] : site.issues[newer--];
    if (count + next.items.length > LIMIT.listItems * 1.4) break;
    picked.push(next);
    count += next.items.length;
  }
  const groups = picked
    .sort((a, b) => site.issues.indexOf(a) - site.issues.indexOf(b))
    .map(
      (i) => html`
        <h2><a href="${i.url}"${i === issue && !current && ' aria-current="page"'}>${i.year === site.year ? i.short : i.label}</a></h2>
        ${i.items.map((x) => row(x, current))}`,
    );
  return `${groups.join('')}<a class="old" href="/archive/">過去の号</a>`;
};

export const topicList = (site: Site, current: Topic) =>
  site.categories
    .map((c) => {
      const topics = site.topics.filter((t) => t.cat === c.id && (site.timeline.get(t.id)?.length || t === current));
      if (!topics.length) return '';
      return html`
        <h2><span>${c.name}</span></h2>
        ${topics.map(
          (t) =>
            `<a class="row one" href="/t/${t.id}/"${t === current ? ' aria-current="page"' : ''}>${topicIcon(t)}<span class="t">${esc(t.name)}</span><small>${esc(t.version || '')}</small></a>`,
        )}`;
    })
    .join('');
