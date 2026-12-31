import fs from 'node:fs';
import { LIMIT, PATHS } from '../config.ts';
import type { Numbers, Repo, Repos } from '../lib/types.ts';
import { canonical } from './feed.ts';
import { apiGet } from './fetch.ts';
import { jstDate } from './rank.ts';
import { MIN, NUMBERS } from './rules.ts';

type Hit = { url?: string; objectID: string; points: number };
type Found = {
  full_name: string;
  stargazers_count: number;
  forks_count: number;
  created_at: string;
  language: string | null;
  description: string | null;
};

const DAY = 86_400_000;
const today = jstDate(Date.now());
const daysAgo = (n: number) => jstDate(Date.now() - n * DAY);
const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(PATHS.content + file, 'utf8'));
const writeJson = (file: string, data: unknown) => fs.writeFileSync(PATHS.content + file, `${JSON.stringify(data, null, 2)}\n`);
const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, n) => list.slice(n * size, (n + 1) * size));

const firstSources = () => {
  const files = fs.readdirSync(`${PATHS.content}posts`).filter((f) => f >= daysAgo(NUMBERS.days));
  const posts = files.map((f) => fs.readFileSync(`${PATHS.content}posts/${f}`, 'utf8')).join('\n');
  return [...new Set([...posts.matchAll(/^出典：.*?\]\((https:[^)]+)\)/gm)].map((m) => m[1]))];
};

const hatena = async (urls: string[]): Promise<Numbers> => {
  const counts = await Promise.all(
    chunks(urls, NUMBERS.hatenaUrls).map((part) => {
      const query = part.map((url) => `url=${encodeURIComponent(url)}`).join('&');
      return apiGet<Record<string, number>>(`https://bookmark.hatenaapis.com/count/entries?${query}`);
    }),
  );
  return Object.fromEntries(
    counts
      .flatMap((c) => Object.entries(c))
      .filter(([, n]) => n >= MIN.hatena)
      .map(([url, n]) => [url, { hatena: n }]),
  );
};

const hackerNews = async (urls: string[]): Promise<Numbers> => {
  const since = Math.floor((Date.now() - (NUMBERS.days + 2) * DAY) / 1000);
  const filters = encodeURIComponent(`created_at_i>${since},points>=${MIN.hn}`);
  const { hits } = await apiGet<{ hits: Hit[] }>(
    `https://hn.algolia.com/api/v1/search_by_date?tags=story&hitsPerPage=1000&numericFilters=${filters}`,
  );
  const best = new Map<string, Hit>();
  for (const hit of hits.toSorted((a, b) => a.points - b.points)) if (hit.url) best.set(canonical(hit.url), hit);
  return Object.fromEntries(
    urls.flatMap((url) => {
      const hit = best.get(canonical(url));
      return hit ? [[url, { hn: hit.points, thread: hit.objectID }]] : [];
    }),
  );
};

const search = async (query: string) => {
  const address = `https://api.github.com/search/repositories?sort=stars&order=desc&per_page=${NUMBERS.repos}&q=${encodeURIComponent(query)}`;
  return (await apiGet<{ items: Found[] }>(address)).items;
};

const stars = async (urls: string[]): Promise<Numbers> => {
  const names = urls.flatMap((url) => url.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)$/)?.[1] || []);
  const found = await Promise.all(chunks(names, NUMBERS.reposPerSearch).map((part) => search(part.map((n) => `repo:${n}`).join(' '))));
  return Object.fromEntries(found.flat().map((r) => [`https://github.com/${r.full_name}`, { stars: r.stargazers_count }]));
};

export const looksOrganic = (r: Pick<Found, 'stargazers_count' | 'forks_count'>) => r.forks_count >= r.stargazers_count * MIN.forksPerStar;

const unexplained = (list: Found[], notes: Record<string, string>) => {
  const last = list.filter((r) => notes[r.full_name])[LIMIT.repos - 1];
  return list.slice(0, last && list.indexOf(last)).filter((r) => !(r.full_name in notes));
};

const newRepos = async (): Promise<Repo[]> => {
  const week = daysAgo(LIMIT.weekDays);
  const found = await Promise.all([search(`created:>=${week}`), search(`created:${daysAgo(LIMIT.monthDays)}..${daysAgo(LIMIT.weekDays + 1)}`)]);
  const notes = readJson<Record<string, string>>('notes.json');
  for (const r of found.flatMap((list) => unexplained(list.filter(looksOrganic), notes)))
    console.log(`説明なし：${r.full_name} ${r.stargazers_count} ${r.description || ''}`);
  return found
    .flat()
    .filter(looksOrganic)
    .map((r) => ({ name: r.full_name, stars: r.stargazers_count, created: jstDate(Date.parse(r.created_at)), language: r.language || '' }));
};

const attempt = async <T>(name: string, fallback: T, task: Promise<T>) => {
  try {
    return await task;
  } catch (e) {
    console.error(`失敗：${name} ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
    return fallback;
  }
};

if (import.meta.main) {
  const urls = firstSources();
  const numbers = readJson<Numbers>('numbers.json');
  const [byHatena, byHackerNews, byGitHub, repos] = await Promise.all([
    attempt<Numbers>('はてなブックマーク', {}, hatena(urls)),
    attempt<Numbers>('Hacker News', {}, hackerNews(urls)),
    attempt<Numbers>('GitHub の星', {}, stars(urls)),
    attempt<Repo[]>('GitHub の新着', [], newRepos()),
  ]);
  for (const url of urls) {
    const found = { ...byHatena[url], ...byHackerNews[url], ...byGitHub[url] };
    if (Object.keys(found).length) numbers[url] = { ...numbers[url], ...found, date: today };
  }
  writeJson('numbers.json', numbers);
  if (repos.length) writeJson('repos.json', { date: today, repos } satisfies Repos);
  console.log(`反響 ${Object.keys(numbers).length}、リポジトリ ${repos.length}`);
}
