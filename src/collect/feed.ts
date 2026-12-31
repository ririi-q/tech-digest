import type { Source } from '../lib/types.ts';

export type Entry = { title: string; url: string; at: number; source: Source; points: number };
type Release = { draft: boolean; name: string | null; tag_name: string; html_url: string; published_at: string };
type Hit = { title: string; url?: string; objectID: string; created_at_i: number; points: number };

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[(.*?)\]\]>/gs, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;|&apos;/g, "'")
    .replace(/&amp;/g, '&');

const text = (s: string) =>
  decode(decode(s))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const canonical = (address: string) => {
  if (!URL.canParse(address)) return address;
  const url = new URL(address);
  if (!url.hostname.includes('cloudflare')) url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (/^(utm_|ref$|source$)/.test(key)) url.searchParams.delete(key);
  return url.href
    .replace(/\/$/, '')
    .replace(/^http:/, 'https:')
    .replace('//www.', '//');
};

const fromReleases = (body: string, source: Source): Entry[] =>
  (JSON.parse(body) as Release[])
    .filter((r) => !r.draft)
    .map((r) => ({
      title: r.name && /\d/.test(r.name) ? r.name : r.tag_name,
      url: canonical(r.html_url),
      at: Date.parse(r.published_at),
      source,
      points: 0,
    }));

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
      points: Number(description.match(/Points: (\d+)/)?.[1] || 0),
    };
  });

export const parseFeed = (body: string, source: Source) => {
  const parser = { '[': fromReleases, '{': fromHackerNews }[body[0]] || fromXml;
  return parser(body, source).filter((e) => e.title && e.url);
};

export const inScope = (e: Entry) => !e.source.only || new RegExp(e.source.only).test(e.title);
