import { LIMIT } from '../config.ts';
import { blocks, esc, inline, plain } from '../lib/markdown.ts';
import type { Event, Issue, Item, Page, Site, Topic } from '../lib/types.ts';
import { html } from './html.ts';
import { artwork, axis, cover, history, itemIcon, sourceList, timelineCells, topicChip, topicIcon } from './parts.ts';
import { issueList, shell, topicList } from './shell.ts';

export const buildPages = (site: Site): Page[] => [
  homePage(site),
  ...site.issues.map((i) => issuePage(site, i)),
  ...site.items.map((i, at) => itemPage(site, i, site.items[at - 1], site.items[at + 1])),
  topicsPage(site),
  ...site.topics.flatMap((t) => topicPages(site, t)),
  todoPage(site),
  archivePage(site),
  aboutPage(site),
  notFoundPage(site),
];

const events = (site: Site, t: Topic) => site.timeline.get(t.id) || [];
const isRecent = (site: Site) => (e: Event) => e.at >= site.months[0];

const article = (i: Item) => html`
  <article>
    ${itemIcon(i)}
    <div>
      <h3><a href="${i.url}">${inline(i.title)}</a></h3>
      <p class="meta">${i.date}<span>${esc(i.status)}</span></p>
      <div class="body">${i.html}</div>
      ${sourceList(i)}
    </div>
  </article>`;

const issueMain = (issue: Issue, isHome: boolean) => html`
  ${cover(issue)}
  <p class="when">${issue.label}</p>
  <h1>${isHome ? `<a href="${issue.url}">${inline(issue.title)}</a>` : inline(issue.title)}</h1>
  <p class="lead">${inline(issue.lead)}</p>
  ${issue.sections.map(
    (s) => html`
      <section>
        <h2>${s.name}</h2>
        ${s.body.some((l) => l.trim()) && `<div class="body">${blocks(s.body)}</div>`}
        ${s.items.map(article)}
      </section>`,
  )}`;

const homePage = (site: Site): Page => {
  const { current, info } = site;
  const main = issueMain(current, true);
  return {
    url: '/',
    title: `${info.name}｜${info.tagline}`,
    kind: 'home',
    color: current.cover?.topic.color,
    description: info.description,
    html: shell(site, { tab: '', list: issueList(site, current), listKey: 'news', main, title: current.label }),
  };
};

const issuePage = (site: Site, issue: Issue): Page => ({
  url: issue.url,
  title: issue.label,
  kind: 'issue',
  color: issue.cover?.topic.color,
  description: plain(`${issue.title}。${issue.lead}`),
  html: shell(site, { tab: '', list: issueList(site, issue), listKey: 'news', main: issueMain(issue, false), title: issue.label }),
});

const itemPage = (site: Site, item: Item, newer?: Item, older?: Item): Page => {
  const [topic] = item.topics;
  const main = html`
    ${item.topics.length > 0 && `<p class="chips">${item.topics.map(topicChip).join('')}</p>`}
    <h1>${inline(item.title)}</h1>
    <p class="meta">${item.date}<span>${esc(item.status)}</span></p>
    <div class="body">${item.html}</div>
    ${sourceList(item)}
    ${topic && itemHistory(site, topic, item)}
    <nav class="pn" aria-label="前後の記事">
      ${newer && `<a rel="prev" href="${newer.url}"><small>前</small>${inline(newer.title)}</a>`}
      ${older && `<a rel="next" href="${older.url}"><small>次</small>${inline(older.title)}</a>`}
    </nav>`;
  return {
    url: item.url,
    title: plain(item.title),
    color: topic?.color,
    kind: 'item',
    description: item.summary,
    html: shell(site, { tab: '', list: issueList(site, item.issue, item), listKey: 'news', main, title: plain(item.title) }),
  };
};

const itemHistory = (site: Site, topic: Topic, item: Item) => {
  const all = events(site, topic);
  if (all.length < 2) return '';
  const from = Math.max(0, all.findIndex((e) => e.item === item) - 3);
  return html`
    <section>
      <h2>${esc(topic.name)}の経緯</h2>
      ${history(all.slice(from, from + LIMIT.historyPerItem), { current: item })}
    </section>`;
};

const strip = (site: Site, topic: Topic) => {
  const all = events(site, topic);
  if (all.filter(isRecent(site)).length < 2) return '';
  return html`<div class="solo">${axis(site.months)}<div class="r">${timelineCells(topic, all, site.months, LIMIT.dotsPerMonth)}</div></div>`;
};

export const filterCss = (site: Site) =>
  `${site.categories.map((c) => `body:has(#f-${c.id}:checked) :is(.wall>a,.board>.r):not(.f-${c.id})`).join(',')}{display:none}`;

const topicsPage = (site: Site): Page => {
  const order = (t: Topic) => site.categories.findIndex((c) => c.id === t.cat);
  const topics = site.topics.filter((t) => t.depth !== 'wide' || events(site, t).length).sort((a, b) => order(a) - order(b));
  const dots = site.topics.reduce((n, t) => n + events(site, t).filter(isRecent(site)).length, 0);
  const maxDots = dots > LIMIT.dotsPerBoard ? 0 : LIMIT.dotsPerMonth;
  const filters = [
    { id: 'all', name: 'すべて', count: topics.length },
    ...site.categories.map((c) => ({ id: c.id, name: c.name, count: topics.filter((t) => t.cat === c.id).length })),
  ];
  const list = html`
    <h2 id="filter"><span>分野</span></h2>
    <div class="filter" role="radiogroup" aria-labelledby="filter">
      ${filters.map(
        (f, i) =>
          `<label class="row"><input type="radio" name="f" id="f-${f.id}"${i ? '' : ' checked'}><span class="t">${f.name}</span><small>${f.count}</small></label>`,
      )}
    </div>`;
  const main = html`
    <div class="tools">
      <h1>技術</h1>
      <div class="view" role="radiogroup" aria-label="表示">
        <label><input type="radio" name="v" id="v-wall" checked>表紙</label>
        <label><input type="radio" name="v" id="v-board">年表</label>
      </div>
    </div>
    <div class="wall">
      ${topics.map((t) => `<a class="f-${t.cat}" href="/t/${t.id}/">${artwork(t, 'art')}<span class="t">${esc(t.name)}</span><small>${esc(t.version || '')}</small></a>`)}
    </div>
    <div class="board">
      ${axis(site.months, '<span></span>')}
      ${topics
        .filter((t) => events(site, t).some(isRecent(site)))
        .map(
          (t) => html`
            <div class="r f-${t.cat}" style="--c:${t.color}">
              <a class="who" href="/t/${t.id}/">${topicIcon(t, 26)}${esc(t.name)}</a>
              ${timelineCells(t, events(site, t), site.months, maxDots)}
            </div>`,
        )}
    </div>`;
  const description = `${site.categories.map((c) => c.name).join('・')}の技術 ${topics.length} 件の、最新の版と経緯`;
  return { url: '/t/', title: '技術', kind: 'topics', description, html: shell(site, { tab: 't/', list, listKey: 'filter', main, title: '技術' }) };
};

const topicPages = (site: Site, topic: Topic): Page[] => {
  const all = events(site, topic);
  const byYear = Map.groupBy(all.slice(LIMIT.historyPerTopic), (e) => Math.floor(e.at / 12));
  const page = (path: string, title: string, main: string): Page => ({
    url: `/t/${topic.id}/${path}`,
    title,
    color: topic.color,
    kind: 'topic',
    description: `${topic.name} の最新の版、対応の期限、${all.length} 件の経緯`,
    html: shell(site, { tab: 't/', list: topicList(site, topic), listKey: 'topics', main, title }),
  });
  const due = [
    ...site.urgent.filter((x) => x.topic === topic.id).map((x) => ['今すぐ', `${x.name} を ${x.to}に更新`]),
    ...site.deadlines.filter((x) => x.topic === topic.id).map((x) => [x.date, x.text]),
  ];
  const upgraded = topic.from && topic.from !== topic.version;
  const main = html`
    <div class="th">
      ${artwork(topic, 'art')}
      <div>
        <h1>${esc(topic.name)}</h1>
        ${topic.version && `<p class="meta">${upgraded ? `${esc(topic.from || '')} → ` : ''}${esc(topic.version)}</p>`}
      </div>
    </div>
    ${due.map(([date, text]) => `<p class="due"><time>${date}</time>${inline(text)}</p>`)}
    ${all.length > 0 && `<section><h2>経緯</h2>${strip(site, topic)}${history(all.slice(0, LIMIT.historyPerTopic), { summary: true })}</section>`}
    ${
      byYear.size > 0 &&
      html`
        <section>
          <h2>以前</h2>
          <p class="days">${[...byYear.keys()].map((y) => `<a href="/t/${topic.id}/${y}/">${y}年</a>`)}</p>
        </section>`
    }`;
  return [
    page('', topic.name, main),
    ...[...byYear].map(([y, list]) =>
      page(`${y}/`, `${topic.name} ${y}年`, `<p class="chips">${topicChip(topic)}</p><h1>${y}年</h1><section>${history(list)}</section>`),
    ),
  ];
};

const todoPage = (site: Site): Page => {
  const iconOf = (id: string) => site.topics.filter((t) => t.id === id).map((t) => topicIcon(t));
  const main = html`
    <h1>対応</h1>
    <section>
      <h2>今すぐ</h2>
      <ul class="act">
        ${site.urgent.map(
          (x, i) => html`
            <li>
              <input type="checkbox" id="u${i}" data-t="${esc(x.name + x.to)}">
              ${iconOf(x.topic)}
              <label for="u${i}"><b>${esc(x.name)}</b><small>${esc(x.to)}</small></label>
              <a href="/t/${x.topic}/" aria-label="${esc(x.name)}の経緯">経緯</a>
            </li>`,
        )}
      </ul>
    </section>
    <section>
      <h2>期限</h2>
      <ol class="act">
        ${site.deadlines.map((x) => `<li><time>${x.date}</time>${iconOf(x.topic)}<a href="/t/${x.topic}/">${inline(x.text)}</a></li>`)}
      </ol>
    </section>`;
  return {
    url: '/todo/',
    title: '対応',
    kind: 'todo-page',
    description: '更新が必要な版と、サポート終了などの期限',
    html: shell(site, { tab: 'todo/', list: issueList(site, site.current), listKey: 'news', main, title: '対応' }),
  };
};

const archiveRow = (issue: Issue) => html`
  <a class="past" href="${issue.url}">
    ${issue.cover && artwork(issue.cover.topic)}
    <span><small>${issue.label}</small><span class="t">${inline(issue.title)}</span></span>
  </a>`;

const archivePage = (site: Site): Page => {
  const recent = site.issues.slice(0, LIMIT.archiveCovers);
  const older = Map.groupBy(site.issues.slice(LIMIT.archiveCovers), (i) => i.id.slice(0, 7));
  const main = html`
    <h1>過去の号</h1>
    <div class="shelf">${recent.map(archiveRow)}</div>
    ${[...older].map(
      ([month, list]) => html`
        <section>
          <h2>${+month.slice(0, 4)}年${month.length > 4 && `${+month.slice(5)}月`}</h2>
          <p class="days">${list.map((i) => `<a href="${i.url}">${i.kind === 'day' ? +i.id.slice(8) : 'まとめ'}</a>`)}</p>
        </section>`,
    )}`;
  return {
    url: '/archive/',
    title: '過去の号',
    kind: 'archive',
    description: '公開したすべての号',
    html: shell(site, { tab: '', list: issueList(site, site.current), listKey: 'news', main, title: '過去の号' }),
  };
};

const TIERS = ['', '公式', '専門の媒体・個人', '話題の把握'];
const ROUTES = { api: '公式の API', feed: '公式のフィード', browser: 'ブラウザーで閲覧', x: '公開されている投稿', none: '取得しない' };

const aboutPage = (site: Site): Page => {
  const main = html`
    <h1>このサイトについて</h1>
    <dl class="foot big">
      <dt>執筆</dt><dd>Claude（AI）</dd>
      <dt>更新</dt><dd>毎朝</dd>
      <dt>未確認</dt><dd>出典で確かめられなかった点を、記事ごとに記載</dd>
      <dt>誤りの連絡</dt><dd><a href="${site.info.repository}/issues">GitHub の Issue</a></dd>
    </dl>
    <section>
      <h2>分野</h2>
      <div class="tw" tabindex="0" role="region" aria-label="分野の一覧"><table>
        <thead><tr><th scope="col">分野</th><th scope="col">対象</th><th scope="col">対象外</th></tr></thead>
        <tbody>${site.categories.map((c) => `<tr><td>${c.name}</td><td>${esc(c.in)}</td><td>${esc(c.out)}</td></tr>`)}</tbody>
      </table></div>
    </section>
    <section>
      <h2>収集元</h2>
      <div class="tw" tabindex="0" role="region" aria-label="収集元の一覧"><table>
        <thead><tr><th scope="col">名前</th><th scope="col">種類</th><th scope="col">取得</th></tr></thead>
        <tbody>
          ${site.sources
            .filter((s) => s.route !== 'none')
            .map((s) => {
              const link = s.route === 'x' ? 'https://x.com' : new URL(s.url).origin;
              const route = ROUTES[s.route || (/api\.|algolia/.test(s.url) ? 'api' : 'feed')];
              return `<tr><td><a href="${esc(link)}">${esc(s.id)}</a></td><td>${TIERS[s.tier]}</td><td>${route}</td></tr>`;
            })}
        </tbody>
      </table></div>
    </section>`;
  return {
    url: '/about/',
    title: 'このサイトについて',
    kind: 'about',
    description: '執筆の方法、扱う分野、収集元',
    html: shell(site, { list: issueList(site, site.current), listKey: 'news', main, title: 'このサイトについて' }),
  };
};

const notFoundPage = (site: Site): Page => {
  const title = 'ページが見つからない';
  const main = `<h1>${title}</h1><p class="lead"><a href="/">最新の号</a></p>`;
  return { url: '/404.html', title, kind: 'missing', html: shell(site, { list: issueList(site, site.current), listKey: 'news', main, title }) };
};
