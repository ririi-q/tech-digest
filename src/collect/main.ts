import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { PATHS } from '../config.ts';
import { loadSite } from '../lib/content.ts';
import type { Source, State, Taxonomy, Topic } from '../lib/types.ts';
import { canonical, type Entry, inScope, parseFeed } from './feed.ts';
import { politeGet } from './fetch.ts';
import { type Candidate, jstDate, rank } from './rank.ts';
import { suggestDepth } from './review.ts';
import { MAX, MIN, REVIEW } from './rules.ts';

type Cycle = { cycle: string; latest: string; latestReleaseDate: string; eol: string | boolean };
type Health = { id: string; ok: boolean; items?: number; error?: string };

const DAY = 86_400_000;
const { values: args } = parseArgs({ options: { date: { type: 'string', default: jstDate(Date.now()) }, days: { type: 'string', default: '2' } } });
const end = Date.parse(`${args.date}T24:00:00+09:00`);
const start = end - Number(args.days) * DAY;
const inPeriod = (e: Entry) => e.at >= start && e.at < end;

const readJson = <T>(file: string, fallback?: T): T =>
  fallback !== undefined && !fs.existsSync(PATHS.content + file) ? fallback : JSON.parse(fs.readFileSync(PATHS.content + file, 'utf8'));
const writeJson = (file: string, data: unknown) => fs.writeFileSync(PATHS.content + file, `${JSON.stringify(data, null, 2)}\n`);

const taxonomy = readJson<Taxonomy>('taxonomy.json');
const sources = readJson<Source[]>('sources.json');
const health: Health[] = [];

const attempt = async <T>(id: string, fallback: T, task: () => Promise<{ value: T; items: number }>) => {
  try {
    const { value, items } = await task();
    health.push({ id, ok: items > 0, items });
    return value;
  } catch (e) {
    health.push({ id, ok: false, error: String(e instanceof Error ? e.message : e).slice(0, 80) });
    return fallback;
  }
};

const readFeed = (s: Source) =>
  attempt<Entry[]>(s.id, [], async () => {
    const all = parseFeed(await politeGet(s.url), s);
    return { value: all.filter((e) => inPeriod(e) && inScope(e)), items: all.length };
  });

const readLifecycle = (t: Topic) =>
  attempt<State>(`endoflife ${t.id}`, {}, async () => {
    const cycles: Cycle[] = JSON.parse(await politeGet(`https://endoflife.date/api/${t.eol}.json`));
    const due = cycles.flatMap(({ eol, cycle }) =>
      typeof eol === 'string' && Date.parse(eol) >= end - DAY && Date.parse(eol) < end + 366 * DAY ? [{ date: eol, cycle }] : [],
    );
    const [newest] = cycles;
    return { value: { [t.id]: { version: newest.latest, date: newest.latestReleaseDate, due } }, items: cycles.length };
  });

const publishedUrls = () => {
  const posts = fs.readdirSync(`${PATHS.content}posts`).flatMap((f) => {
    const links = fs.readFileSync(`${PATHS.content}posts/${f}`, 'utf8').matchAll(/\]\((https:[^)]+)\)/g);
    return [...links].map((m) => canonical(m[1]));
  });
  const proposed = fs
    .readdirSync(`${PATHS.content}inbox`)
    .filter((f) => f.endsWith('.json') && f < args.date)
    .flatMap((f) => readJson<{ picked: Candidate[] }>(`inbox/${f}`).picked.flatMap((c) => c.from.map((x) => x.url)));
  return new Set([...posts, ...proposed]);
};

const xPosts = (entries: Entry[], published: Set<string>, max: number) => {
  const posts = entries
    .filter((e) => /^https:\/\/(x|twitter)\.com\/[^/]+\/(status|article)\/\d+/.test(e.url))
    .map((e) => ({ title: e.title, url: e.url.replace('//twitter.com', '//x.com'), points: e.points }));
  return [...new Map(posts.map((p) => [p.url, p])).values()]
    .filter((p) => !published.has(p.url))
    .sort((a, b) => b.points - a.points)
    .slice(0, max);
};

const patchReleases = (dropped: Candidate[]) => {
  const core = new Set(taxonomy.topics.filter((t) => t.depth === 'core').map((t) => t.id));
  const patches = dropped.filter((c) => c.kind === 'patch' && c.topic && core.has(c.topic));
  return [...Map.groupBy(patches, (c) => c.topic)].map(([topic, list]) => ({ topic, urls: list.map((c) => c.url) }));
};

type Failures = { date: string; days: Record<string, number>; before: Record<string, number> };

const countFailures = () => {
  const last = readJson<Failures>('health.json', { date: '', days: {}, before: {} });
  const before = last.date === args.date ? last.before : last.days;
  const days = Object.fromEntries(health.filter((h) => !h.ok).map((h) => [h.id, (before[h.id] || 0) + 1]));
  writeJson('health.json', { date: args.date, days, before });
  return Object.keys(days).filter((id) => days[id] >= REVIEW.failedDays);
};

fs.mkdirSync(`${PATHS.content}inbox`, { recursive: true });
const xSource = sources.find((s) => s.route === 'x');
const [feeds, lifecycles, xEntries] = await Promise.all([
  Promise.all(sources.filter((s) => s.url && !s.route).map(readFeed)),
  Promise.all(taxonomy.topics.filter((t) => t.eol).map(readLifecycle)),
  xSource ? readFeed(xSource) : [],
]);
const entries = feeds.flat();
const site = loadSite([]);
const published = publishedUrls();
const ranked = rank(entries, published, taxonomy);
const picked = ranked.filter((c) => !c.drop);
const dropped = ranked.filter((c) => c.drop && c.drop !== '掲載済み');
const x = xPosts(xEntries, published, xSource?.max || 0);
const onX = new Set(x.map((p) => canonical(p.url)));
const talk = dropped
  .filter((c) => (c.points || 0) >= MIN.talkPoints && !onX.has(c.url.replace('//twitter.com', '//x.com')))
  .sort((a, b) => (b.points || 0) - (a.points || 0))
  .slice(0, MAX.talk);

writeJson(`inbox/${args.date}.json`, {
  picked,
  versions: patchReleases(dropped),
  talk: talk.map(({ title, url, date, points }) => ({ title, url, date, points })),
  x,
  browser: sources.filter((s) => s.route === 'browser').map(({ id, url }) => ({ id, url })),
  search: taxonomy.categories.map(({ id, ask }) => ({ id, ask })),
  suggestions: suggestDepth(site.topics, site.byTag, site.items.at(-1)?.date || args.date, args.date),
  dropped: dropped.map(({ title, url, score, drop }) => ({ title, url, score, drop })),
  health,
});
writeJson('state.json', Object.assign(readJson<State>('state.json', {}), ...lifecycles));

console.log(`読込 ${entries.length}、統合 ${ranked.length}、候補 ${picked.length}`);
for (const h of health.filter((x) => !x.ok)) console.log(`失敗：${h.id} ${h.error || '0 件'}`);
const broken = countFailures();
if (broken.length) {
  console.error(`${REVIEW.failedDays} 日続けて失敗：${broken.join('、')}`);
  process.exitCode = 1;
}
