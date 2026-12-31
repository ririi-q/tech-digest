import { LIMIT } from '../config.ts';
import { esc } from '../lib/markdown.ts';
import type { Site, Tag } from '../lib/types.ts';
import { html } from './html.ts';
import { icon } from './parts.ts';

const SEARCH = 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20.500 20.500';
const BAR = [
  { path: '/', name: '最新', icon: 'M4 6h16M4 12h16M4 18h10' },
  { path: '/t/action/', name: '要対応', icon: 'M4 12.5l5 5L20 6.5' },
  { path: '/t/', name: 'タグ', icon: 'M9 4 7 20M17 4l-2 16M4 9h17M3 15h17' },
];

const line = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;

const sideTags = (site: Site, current?: Tag) => {
  const recent = (t: Tag) => (site.byTag.get(t.id) || []).slice(0, LIMIT.recentItems).filter((i) => i.date >= since).length;
  const since = new Date(Date.parse(site.latest) - LIMIT.recentDays * 86_400_000).toISOString().slice(0, 10);
  const small = site.tags
    .filter((t) => !t.main)
    .sort((a, b) => recent(b) - recent(a))
    .slice(0, LIMIT.sideTags);
  if (current && !current.main && !small.includes(current)) small.push(current);
  return { main: site.tags.filter((t) => t.main), small };
};

type Parts = { path: string; tag?: Tag; main: string; title: string };

export const shell = (site: Site, { path, tag, main, title }: Parts) => {
  const { main: mains, small } = sideTags(site, tag);
  const current = (to: string) => to === path && ' aria-current="page"';
  const link = (t: Tag) => `<a href="/t/${t.id}/"${current(`/t/${t.id}/`) || ''}>${t.main ? '' : icon(t)}${esc(t.name)}</a>`;
  return html`
    <a class="skip" href="#main">本文へ移動</a>
    <div class="app">
      <aside>
        <a class="name" href="/"><img src="/favicon.svg" width="22" height="22" alt=""><b>${site.info.name}</b></a>
        <button class="find" type="button" aria-keyshortcuts="Meta+K Control+K">${line(SEARCH)}検索<kbd>⌘K</kbd></button>
        <nav class="side" aria-label="タグ">
          <a href="/"${current('/')}>すべて</a>
          ${mains.map(link)}
          <hr>
          ${small.map(link)}
          <a class="more" href="/t/"${current('/t/')}>すべてのタグ</a>
        </nav>
      </aside>
      <main id="main" tabindex="-1"><div class="col">${main}</div></main>
      <footer>
        <a href="/about/">Claude（AI）が執筆</a>
        <a href="${site.info.repository}/issues/new?title=${encodeURIComponent(`誤りの連絡：${title}`)}">誤りの連絡</a>
        ${site.info.url && '<a href="/feed.xml">RSS</a>'}
      </footer>
      <nav class="bar" aria-label="画面">
        ${BAR.filter((b) => b.path !== '/t/action/' || site.byTag.get('action')?.length).map((b) => `<a href="${b.path}"${current(b.path) || ''}>${line(b.icon)}${b.name}</a>`)}
        <button class="find" type="button">${line(SEARCH)}検索</button>
      </nav>
    </div>
    <dialog aria-label="検索" closedby="any">
      <input type="search" placeholder="記事とタグを検索" aria-label="記事とタグを検索">
      <p role="status"></p>
      <div class="hits"></div>
    </dialog>`;
};
