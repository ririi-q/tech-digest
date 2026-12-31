import { LIMIT } from '../config.ts';
import { esc, plain } from '../lib/markdown.ts';
import type { Issue, Page, Site } from '../lib/types.ts';
import { html } from '../view/html.ts';
import type { File } from './assets.ts';

const publishedAt = (issue: Issue) => {
  const [y, m = 12, d] = issue.id.split('-').map(Number);
  return new Date(Date.UTC(y, d ? m - 1 : m, d || 0));
};

const rss = ({ info, items }: Site) => html`
  <?xml version="1.0" encoding="UTF-8"?>
  <rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
    <title>${esc(info.name)}</title>
    <link>${info.url}/</link>
    <description>${esc(info.description)}</description>
    <language>ja</language>
    <atom:link href="${info.url}/feed.xml" rel="self" type="application/rss+xml"/>
    ${items.slice(0, LIMIT.feedItems).map(
      (i) => html`
        <item>
          <title>${esc(plain(i.title))}</title>
          <link>${info.url}${i.url}</link>
          <guid>${info.url}${i.url}</guid>
          <pubDate>${publishedAt(i.issue).toUTCString()}</pubDate>
          <description>${esc(i.summary)}</description>
        </item>`,
    )}
  </channel></rss>`;

const sitemap = ({ info }: Site, pages: Page[]) => html`
  <?xml version="1.0" encoding="UTF-8"?>
  <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
    ${pages.filter((p) => p.kind !== 'missing').map((p) => `<url><loc>${info.url}${p.url}</loc></url>`)}
  </urlset>`;

const llms = ({ info, issues, topics }: Site) =>
  [
    `# ${info.name}`,
    `> ${info.description}`,
    '## 号',
    ...issues.slice(0, LIMIT.feedItems).map((i) => `- [${i.label}](${info.url}${i.url}): ${plain(i.title)}`),
    '## 技術',
    ...topics.map((t) => `- [${t.name}](${info.url}/t/${t.id}/)`),
    '',
  ].join('\n');

export const feeds = (site: Site, pages: Page[]): File[] => {
  if (!site.info.url) return [['robots.txt', 'User-agent: *\nAllow: /\n']];
  return [
    ['feed.xml', rss(site)],
    ['sitemap.xml', sitemap(site, pages)],
    ['llms.txt', llms(site)],
    ['robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.info.url}/sitemap.xml\n`],
  ];
};
