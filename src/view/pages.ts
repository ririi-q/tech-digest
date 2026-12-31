import { LIMIT, RESTORE_VIEW } from '../config.ts';
import { asOf, dayLabel } from '../lib/content.ts';
import { esc, inline, plain } from '../lib/markdown.ts';
import type { Item, Page, Site, Tag } from '../lib/types.ts';
import { html } from './html.ts';
import { action, days, icon, reactions, repoList, tagLinks } from './parts.ts';
import { shell } from './shell.ts';

export const buildPages = (site: Site): Page[] => [
  ...listPages(site, site.items),
  ...site.tags.flatMap((t) => listPages(site, site.byTag.get(t.id) || [], t)),
  ...[...Map.groupBy(site.items, (i) => i.date)].map(([date, items]) => dayPage(site, date, items)),
  ...site.items.map((i, at) => itemPage(site, i, site.items[at - 1], site.items[at + 1])),
  reposPage(site),
  tagsPage(site),
  aboutPage(site),
  notFoundPage(site),
];

const VIEWS = [
  { id: 'list', name: 'リスト' },
  { id: 'grid', name: 'グリッド' },
  { id: 'time', name: '年表' },
];
const views = html`
  <fieldset class="views">
    <legend class="hide">表示</legend>
    ${VIEWS.map(({ id, name }, n) => `<label><input type="radio" name="view" value="${id}"${n ? '' : ' checked'}>${name}</label>`)}
  </fieldset>
  <script>${RESTORE_VIEW}</script>`;

const listPages = (site: Site, items: Item[], tag?: Tag): Page[] => {
  const { info } = site;
  const count = Math.ceil(items.length / LIMIT.pageItems);
  const urlOf = (n: number) => {
    if (n === 1) return tag ? `/t/${tag.id}/` : '/';
    return tag ? `/t/${tag.id}/${n}/` : `/p/${n}/`;
  };
  return Array.from({ length: count }, (_, at): Page => {
    const n = at + 1;
    const isHome = !tag && n === 1;
    const name = `${tag?.name || 'すべて'}${n > 1 ? ` ${n} ページ` : ''}`;
    const title = isHome ? `${info.name}｜${info.tagline}` : name;
    const tool = html`${tag && icon(tag)}<h1>${isHome && `<span class="hide">${info.name}：${info.tagline}。</span>`}${esc(name)}</h1><small>${items.length} 件</small>${views}`;
    const main = html`
      ${days(site, items.slice(at * LIMIT.pageItems, n * LIMIT.pageItems), { lead: isHome })}
      ${
        count > 1 &&
        html`<nav class="pn" aria-label="ページ">
          ${n > 1 && `<a rel="prev" href="${urlOf(n - 1)}">新しい記事</a>`}
          ${n < count && `<a rel="next" href="${urlOf(n + 1)}">以前の記事</a>`}
        </nav>`
      }`;
    return {
      url: urlOf(n),
      title,
      kind: isHome ? 'home' : 'list',
      description: tag ? `${tag.name}の記事 ${items.length} 件` : info.description,
      html: shell(site, { path: urlOf(1), main, title, tool }),
    };
  });
};

const dayPage = (site: Site, date: string, items: Item[]): Page => {
  const title = dayLabel(date, '');
  const main = days(site, items);
  return {
    url: `/${date}/`,
    title,
    kind: 'day',
    description: items.map((i) => plain(i.title)).join('、'),
    html: shell(site, { path: '', main, title }),
  };
};

const related = (site: Site, item: Item) => {
  const small = item.tags.filter((t) => !t.main);
  const near = new Set(small.flatMap((t) => site.byTag.get(t.id)?.slice(0, LIMIT.recentItems) || []));
  near.delete(item);
  const shared = (i: Item) => small.filter((t) => i.tags.includes(t)).length;
  return [...near].sort((a, b) => shared(b) - shared(a) || (a.date < b.date ? 1 : -1)).slice(0, LIMIT.related);
};

const pane = (site: Site, item: Item) => {
  const from = site.items.findIndex((i) => i.date === item.date);
  const sameDay = site.items.filter((i) => i.date === item.date).length;
  const list = site.items.slice(from, from + Math.max(sameDay, LIMIT.pane));
  return html`
    <nav class="pane" aria-label="近い日付の記事">
      ${[...Map.groupBy(list, (i) => i.date)].map(
        ([date, items]) => html`
          <h2>${dayLabel(date, site.latest)}</h2>
          ${items.map((i) => `<a href="${i.url}"${i === item ? ' aria-current="page"' : ''}>${inline(i.title)}<small>${esc(i.face.name)}</small></a>`)}`,
      )}
    </nav>`;
};

const itemPage = (site: Site, item: Item, newer?: Item, older?: Item): Page => {
  const title = plain(item.title);
  const step = (to: Item | undefined, rel: string, name: string, key: string, d: string) => {
    const arrow = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
    return to ? `<a rel="${rel}" href="${to.url}" aria-label="${name}" title="${name}（${key}）">${arrow}</a>` : `<span>${arrow}</span>`;
  };
  const tool = html`
    <nav class="steps" aria-label="前後の記事">
      ${step(newer, 'prev', '前の記事', '←', 'M14.500 5.500 8 12l6.500 6.500')}
      ${step(older, 'next', '次の記事', '→', 'M9.500 5.500 16 12l-6.500 6.500')}
    </nav>
    <a href="/${item.date}/"><b>${dayLabel(item.date, '')}</b></a>
    <span class="now" aria-hidden="true">${inline(item.title)}</span>`;
  const near = related(site, item);
  const main = html`
    ${tagLinks(item)}
    <h1>${inline(item.title)}</h1>
    <p class="meta"><span>出典：${item.sources}</span>${reactions(item)}</p>
    ${action(item)}
    <div class="body">${item.html}</div>
    ${item.unverified && `<p class="note"><b>未確認</b>${inline(item.unverified)}</p>`}
    ${item.tags.some((t) => t.own) && '<p class="note"><b>執筆</b>この記事の当事者である Anthropic の Claude</p>'}
    ${
      near.length > 0 &&
      html`<section class="near">
        <h2>関連</h2>
        ${near.map((i) => `<a href="${i.url}">${icon(i.face)}<span>${inline(i.title)}<small>${dayLabel(i.date, site.latest)}</small></span></a>`)}
      </section>`
    }
    <nav class="pn" aria-label="前後の記事の題名">
      ${newer && `<a rel="prev" href="${newer.url}"><small>前</small>${inline(newer.title)}</a>`}
      ${older && `<a rel="next" href="${older.url}"><small>次</small>${inline(older.title)}</a>`}
    </nav>`;
  return {
    url: item.url,
    title,
    kind: 'item',
    description: item.summary,
    html: shell(site, { path: '', main, title, tool, pane: pane(site, item) }),
  };
};

const reposPage = (site: Site): Page => {
  const { date, list } = site.repos;
  const week = new Date(Date.parse(date) - LIMIT.weekDays * 86_400_000).toISOString().slice(0, 10);
  const { recent = [], older = [] } = Object.groupBy(list, (r) => (r.created >= week ? 'recent' : 'older'));
  const title = 'リポジトリ';
  const main = html`
    <p class="meta">GitHub の星の数。${asOf(date, site.latest)}。説明は開発元の記載の要約で、動作と安全性は未確認</p>
    <section><h2>公開から ${LIMIT.weekDays} 日以内</h2>${repoList(recent.slice(0, LIMIT.repos))}</section>
    <section><h2>公開から ${LIMIT.weekDays + 1}〜${LIMIT.monthDays} 日</h2>${repoList(older.slice(0, LIMIT.repos))}</section>`;
  return {
    url: '/repos/',
    title,
    kind: 'repos',
    description: 'GitHub で星を集めている新しいリポジトリ',
    html: shell(site, { path: '/repos/', main, title }),
  };
};

const tagsPage = (site: Site): Page => {
  const count = (t: Tag) => site.byTag.get(t.id)?.length || 0;
  const tags = site.tags.toSorted((a, b) => Number(Boolean(b.main)) - Number(Boolean(a.main)) || (a.main ? 0 : count(b) - count(a)));
  const main = html`
    <ul class="all">${tags.map((t) => `<li><a href="/t/${t.id}/">${icon(t)}${esc(t.name)}<small>${count(t)}</small></a></li>`)}</ul>`;
  return {
    url: '/t/',
    title: 'タグ',
    kind: 'index',
    description: `${tags.length} 個のタグの一覧`,
    html: shell(site, { path: '/t/', main, title: 'タグ' }),
  };
};

const TIERS = ['', '公式', '専門の媒体・個人', '話題の把握'];
const ROUTES = { api: '公式の API', feed: '公式のフィード', browser: 'ブラウザーで閲覧', x: '公開されている投稿', none: '取得しない' };

const aboutPage = (site: Site): Page => {
  const title = 'このサイトについて';
  const main = html`
    <dl class="facts">
      <dt>執筆</dt><dd>Claude（AI）</dd>
      <dt>更新</dt><dd>毎朝</dd>
      <dt>未確認</dt><dd>出典で確認できなかった点を、記事ごとに記載</dd>
      <dt>誤りの連絡</dt><dd><a href="${site.info.repository}/issues" target="_blank" rel="noopener">GitHub の Issue</a></dd>
    </dl>
    <h2>大きなタグ</h2>
    <div class="tw" tabindex="0" role="region" aria-label="大きなタグの一覧"><table>
      <thead><tr><th scope="col">タグ</th><th scope="col">対象</th><th scope="col">対象外</th></tr></thead>
      <tbody>${site.categories.map((c) => `<tr><td>${c.name}</td><td>${esc(c.in)}</td><td>${esc(c.out)}</td></tr>`)}</tbody>
    </table></div>
    <h2>収集元</h2>
    <div class="tw" tabindex="0" role="region" aria-label="収集元の一覧"><table>
      <thead><tr><th scope="col">名前</th><th scope="col">種類</th><th scope="col">取得</th></tr></thead>
      <tbody>
        ${site.sources
          .filter((s) => s.route !== 'none')
          .map((s) => {
            const link = s.route === 'x' ? 'https://x.com' : new URL(s.url).origin;
            const route = ROUTES[s.route || (/api\.|algolia/.test(s.url) ? 'api' : 'feed')];
            return `<tr><td><a href="${esc(link)}" target="_blank" rel="noopener">${esc(s.id)}</a></td><td>${TIERS[s.tier]}</td><td>${route}</td></tr>`;
          })}
      </tbody>
    </table></div>`;
  return { url: '/about/', title, kind: 'about', description: '執筆の方法、扱う範囲、収集元', html: shell(site, { path: '/about/', main, title }) };
};

const notFoundPage = (site: Site): Page => {
  const title = 'ページが見つからない';
  const main = `<p><a href="/">最新の記事</a></p>`;
  return { url: '/404.html', title, kind: 'missing', html: shell(site, { path: '', main, title }) };
};
