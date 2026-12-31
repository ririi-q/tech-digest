import type { Source } from '../lib/types.ts';

export type Entry = { title: string; url: string; at: number; source: Source; points: number };
type Release = { draft: boolean; name: string | null; tag_name: string; html_url: string; published_at: string };
type Commit = { html_url: string; commit: { message: string; committer: { date: string } } };
type Hit = { title: string; url?: string; objectID: string; created_at_i: number; points: number };

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) => String.fromCodePoint(Number.parseInt(code, hex ? 16 : 10)))
    .replace(/&amp;/g, '&');

const text = (s: string) =>
  decode(decode(s))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const canonical = (address: string) => {
  if (!URL.canParse(address)) return address;
  const url = new URL(address);
  if (!/cloudflare|ziglang/.test(url.hostname)) url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|ref$|source$)/.test(key)) url.searchParams.delete(key);
  return url.href
    .replace(/\/$/, '')
    .replace(/^http:/, 'https:')
    .replace('//www.', '//');
};

const fromGitHub = (body: string, source: Source): Entry[] =>
  (JSON.parse(body) as (Release | Commit)[]).flatMap((x) => {
    if ('commit' in x) {
      const [title] = x.commit.message.split('\n');
      return [{ title, url: canonical(x.html_url), at: Date.parse(x.commit.committer.date), source, points: 0 }];
    }
    if (x.draft) return [];
    const title = x.name && /\d/.test(x.name) ? x.name : x.tag_name;
    return [{ title, url: canonical(x.html_url), at: Date.parse(x.published_at), source, points: 0 }];
  });

const fromHackerNews = (body: string, source: Source): Entry[] =>
  (JSON.parse(body) as { hits: Hit[] }).hits.map((h) => ({
    title: h.title,
    url: canonical(h.url || `https://news.ycombinator.com/item?id=${h.objectID}`),
    at: h.created_at_i * 1000,
    source,
    points: h.points,
  }));

const fromXml = (body: string, source: Source): Entry[] =>
  [...body.matchAll(/<(item|entry)[ >](.*?)<\/\1>/gs)].map(([, , entry]) => {
    const tag = (name: string) => entry.match(new RegExp(`<${name}(?: [^>]*)?>(.*?)</${name}>`, 's'))?.[1] || '';
    const href = (pattern: RegExp) => entry.match(pattern)?.[1];
    const link = text(tag('link')) || href(/<link[^>]*rel="alternate"[^>]*href="([^"]+)"/) || href(/<link[^>]*href="([^"]+)"/) || '';
    const description = tag('description') || tag('content') || tag('summary') || tag('content:encoded');
    return {
      title: text(tag('title')),
      url: canonical(decode(link)),
      at: Date.parse(text(tag('pubDate') || tag('published') || tag('updated') || tag('dc:date'))),
      source,
      points: Number(tag('hatena:bookmarkcount') || description.match(/Points: (\d+)/)?.[1] || 0),
    };
  });

export const parseFeed = (body: string, source: Source) => {
  const parser = { '[': fromGitHub, '{': fromHackerNews }[body[0]] || fromXml;
  return parser(body, source).filter((e) => e.title && e.url);
};

export const inScope = (e: Entry) => !e.source.only || new RegExp(e.source.only).test(e.title);
