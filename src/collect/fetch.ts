import fs from 'node:fs';
import { PATHS } from '../config.ts';
import { FETCH } from './rules.ts';

type RobotsGroup = { agents: string[]; rules: { allow: boolean; path: string }[] };
type Cached = { e: string | null; m: string | null; b: string };

const CACHE = `${PATHS.root}.cache/`;
const headers = { 'user-agent': `${FETCH.agent}/0.1` };
const queues = new Map<string, Promise<unknown>>();
const robots = new Map<string, Promise<string>>();

const parseRobots = (text: string) => {
  const groups: RobotsGroup[] = [];
  let previous = '';
  for (const line of text.split('\n')) {
    const m = line.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      if (previous !== 'user-agent') groups.push({ agents: [], rules: [] });
      groups.at(-1)?.agents.push(m[2].toLowerCase());
    } else if (m[2]) groups.at(-1)?.rules.push({ allow: key === 'allow', path: m[2] });
    previous = key;
  }
  return groups;
};

const pathPattern = (path: string) => new RegExp(`^${path.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}`);

export const isAllowed = (robotsText: string, path: string) => {
  const groups = parseRobots(robotsText);
  const own = groups.filter((g) => g.agents.some((a) => a !== '*' && FETCH.agent.includes(a)));
  const applied = own.length ? own : groups.filter((g) => g.agents.includes('*'));
  const [rule] = applied
    .flatMap((g) => g.rules)
    .filter((r) => pathPattern(r.path).test(path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return rule?.allow ?? true;
};

const queued = (host: string, task: () => Promise<string>) => {
  const run = (queues.get(host) || Promise.resolve()).catch(() => {}).then(task);
  const gap = run.catch(() => {}).then(() => new Promise((done) => setTimeout(done, FETCH.gapMs)));
  queues.set(host, gap);
  return run;
};

const request = (url: string, extra: Record<string, string> = {}) =>
  fetch(url, { headers: { ...headers, ...extra }, signal: AbortSignal.timeout(FETCH.timeoutMs) });

const robotsOf = ({ host, origin }: URL) => {
  const known = robots.get(host);
  if (known) return known;
  const loading = queued(host, async () => {
    const r = await request(`${origin}/robots.txt`);
    if (r.status >= 500) throw Error('robots.txt を確認できない');
    return r.ok ? r.text() : '';
  });
  robots.set(host, loading);
  return loading;
};

export const apiGet = async <T>(address: string): Promise<T> => {
  const body = await queued(new URL(address).host, async () => {
    const r = await request(address);
    if (!r.ok) throw Error(`HTTP ${r.status}`);
    return r.text();
  });
  return JSON.parse(body);
};

export const politeGet = async (address: string) => {
  const url = new URL(address);
  if (!isAllowed(await robotsOf(url), url.pathname + url.search)) throw Error('robots.txt で禁止');
  return queued(url.host, async () => {
    const file = CACHE + Buffer.from(address).toString('base64url').slice(0, 120);
    const old: Cached | undefined = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : undefined;
    const r = await request(address, {
      ...(old?.e ? { 'if-none-match': old.e } : {}),
      ...(old?.m ? { 'if-modified-since': old.m } : {}),
    });
    if (r.status === 304 && old) return old.b;
    if (!r.ok) throw Error(`HTTP ${r.status}`);
    const body = await r.text();
    const cached: Cached = { e: r.headers.get('etag'), m: r.headers.get('last-modified'), b: body };
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(cached));
    return body;
  });
};
