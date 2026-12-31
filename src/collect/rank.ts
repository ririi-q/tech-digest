import type { Taxonomy, Topic } from '../lib/types.ts';
import type { Entry } from './feed.ts';
import { type Kind, MAX, MIN, SCORE, STANDS_ALONE } from './rules.ts';

export type Candidate = {
  title: string;
  url: string;
  date: string;
  topic?: string;
  cat: string;
  kind: Kind;
  score: number;
  why: string[];
  voice?: boolean;
  points?: number;
  from: { id: string; url: string }[];
  drop?: string;
};
type Rules = Pick<Taxonomy, 'topics' | 'kinds' | 'categories'>;
type Group = { entries: Entry[]; topic?: Topic; words: Set<string>; version?: string };

const TIER_LABEL = ['', '公式', '専門の媒体'];
const DEPTH_LABEL: Record<Topic['depth'], string> = { core: '優先する分野', watch: '追う技術', wide: '' };
const SECURITY =
  /CVE-|vulnerab|security (release|update|fix|advisory|patch)|memory corruption|remote code execution|\bRCE\b|backdoor|compromised|exploit|zero[- ]day|\b0[- ]day|privilege escalation|gives (you )?root|root (access|shell)|supply[- ]chain attack|breach|\bflaws?\b|weakness|cyber ?attack|脆弱性|侵害|流出|サイバー攻撃/i;
const NOISE =
  /^(ask hn|webinar|presentation|podcast|sponsored|article)\b|\b(top|best|worst|favou?rite)\b.*\b20\d\d\b|year in review|^security updates for|(参加|出展|登壇|協賛|開催)(レポート|記)|インターン|ランキング|インタビュー|^[[［【]?レポート[\]］】]/i;
const REGION =
  /(?<!generally )\bavailable (in|on) .*\b((?<!cross-|multi-)regions?|govcloud|sovereign cloud)\b|expands? .*(?<!cross-|multi-)\bregions?\b/i;
const TRIAL = /(?<!まとめ)てみ(た(?!い)|ました)/;
const END_OF_LIFE = /deprecat|end[- ]of[- ](life|support)|sunset|retir(e|ing)|shut(ting)? down|サポート終了/i;
const PRERELEASE = /\b(alpha|nightly|canary|rc\.?\d|release candidate)\b/i;
const VERSION = /(?:^|[^\d.])v?(\d+\.\d+(?:\.\d+)?)(-?(?:alpha|beta|rc|canary|next|pre)[\w.]*)?/i;

export const jstDate = (at: number) => new Date(at + 9 * 3_600_000).toISOString().slice(0, 10);
const escapePattern = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const kindOf = (title: string): Kind => {
  if (SECURITY.test(title)) return 'security';
  if (END_OF_LIFE.test(title)) return 'eol';
  const version = title.match(VERSION);
  if (/^next-\d/.test(title) || version?.[2] || PRERELEASE.test(title)) return 'pre';
  if (!version) return 'news';
  const [major, minor, patch = '0'] = version[1].split('.');
  if (major !== '0' && minor === '0' && patch === '0') return 'major';
  return patch === '0' ? 'release' : 'patch';
};

const wordsOf = (title: string) => new Set(title.toLowerCase().match(/[a-z0-9.+#]{3,}|[ァ-ヶー]{3,}|[一-龠]{2,}/g) || []);
const overlap = (a: Set<string>, b: Set<string>) => a.intersection(b).size / Math.min(a.size, b.size || 1);

const topicMatcher = (topics: Topic[]) => {
  const patterns = topics.map((t) => ({ topic: t, pattern: new RegExp(`(^|[^A-Za-z])(${t.alias.map(escapePattern).join('|')})(?![A-Za-z])`) }));
  return (e: Entry) => (e.source.topic ? topics.find((t) => t.id === e.source.topic) : patterns.find((p) => p.pattern.test(e.title))?.topic);
};

const repositoryOf = (url: string) => url.match(/github\.com\/([^/]+\/[^/]+)\/releases\//)?.[1];
const areRivals = (g: Group, url: string) => {
  const repository = repositoryOf(url);
  return Boolean(repository) && g.entries.some((e) => (repositoryOf(e.url) || repository) !== repository);
};

const isSameStory = (g: Group, url: string, next: Omit<Group, 'entries'>) => {
  if (g.entries.some((e) => e.url === url)) return true;
  if (g.topic !== next.topic || areRivals(g, url)) return false;
  if (next.topic && next.version && g.version === next.version) return true;
  return Math.min(next.words.size, g.words.size) > 3 && overlap(next.words, g.words) >= 0.6;
};

const groupStories = (entries: Entry[], topics: Topic[]) => {
  const topicOf = topicMatcher(topics);
  const groups: Group[] = [];
  for (const e of entries.toSorted((a, b) => a.source.tier - b.source.tier || a.at - b.at)) {
    const next = { topic: topicOf(e), words: wordsOf(e.title), version: e.title.match(VERSION)?.[1] };
    const known = groups.find((g) => isSameStory(g, e.url, next));
    if (known) known.entries.push(e);
    else groups.push({ entries: [e], ...next });
  }
  return groups;
};

const score = ({ entries, topic }: Group, kind: Kind, { kinds, categories }: Rules) => {
  const [first] = entries;
  const others = new Set(entries.map((e) => e.source.id)).size - 1;
  const points = Math.max(...entries.map((e) => e.points));
  const hot = SCORE.points.find((h) => points >= h.points);
  const depths = [topic?.depth, categories.find((c) => c.id === first.source.cat)?.depth].flatMap((d) => d || []);
  const depth = depths.sort((a, b) => SCORE.depth[b] - SCORE.depth[a])[0];
  const known = depth && !entries.every((e) => e.source.signal);
  const parts: [number, string][] = [
    [SCORE.tier[first.source.tier], TIER_LABEL[first.source.tier]],
    [known ? SCORE.depth[depth] : 0, known ? DEPTH_LABEL[depth] : ''],
    [SCORE.kind[kind], kinds[kind]],
    [first.source.voice ? SCORE.voice : 0, '発言'],
    [Math.min(SCORE.otherSourcesMax, others * SCORE.otherSource), `ほか ${others} 件の収集元`],
    [hot?.score || 0, `反響 ${points}`],
  ];
  const used = parts.filter(([n]) => n);
  return { total: used.reduce((sum, [n]) => sum + n, 0), why: used.map(([n, label]) => `${n > 0 ? '+' : ''}${n} ${label}`), points, others };
};

const toCandidate = (group: Group, published: Set<string>, rules: Rules): Candidate => {
  const { entries, topic } = group;
  const [first] = entries;
  const kind = kindOf(first.title);
  const { total, why, points, others } = score(group, kind, rules);
  const drops: [boolean, string][] = [
    [entries.some((e) => published.has(e.url)), '掲載済み'],
    [Boolean(first.source.gate) && !others && !points, 'ほかの収集元に話題がない'],
    [entries.every((e) => e.source.signal) && !STANDS_ALONE.includes(kind), '話題だけで一次情報がない'],
    [NOISE.test(first.title) || (kind !== 'security' && TRIAL.test(first.title)), '特集・宣伝の記事'],
    [first.source.tier === 1 && kind !== 'security' && REGION.test(first.title), '提供地域の追加'],
    [kind === 'pre', '試験版'],
    [kind === 'patch' && topic?.depth !== 'core', '修正版だけの公開'],
    [topic?.depth === 'wide' && !others && kind !== 'security' && kind !== 'major', '広く見るだけの技術'],
    [total < MIN.score, '点数が不足'],
  ];
  return {
    title: first.title,
    url: first.url,
    date: jstDate(first.at),
    topic: topic?.id,
    cat: kind === 'security' ? 'security' : topic?.cat || first.source.cat,
    kind,
    score: total,
    why,
    ...(first.source.voice && { voice: true }),
    ...(points && { points }),
    from: entries.map((e) => ({ id: e.source.id, url: e.url })),
    drop: drops.find(([hit]) => hit)?.[1],
  };
};

const applyLimits = (candidates: Candidate[], topics: Topic[]) => {
  const counts = new Map<string, number>();
  const count = (key: string) => counts.get(key) || 0;
  for (const c of candidates) {
    if (c.drop) continue;
    const depth = topics.find((t) => t.id === c.topic)?.depth;
    const limits: [key: string, max: number, reason: string][] = [
      [`topic:${c.topic}`, depth ? MAX.perTopic[depth] : Number.POSITIVE_INFINITY, '同じ技術の上限'],
      [`category:${c.cat}`, MAX.perCategory, '同じ分野の上限'],
      [`source:${c.from[0].id}`, c.voice ? MAX.perVoice : MAX.perSource, '同じ収集元の上限'],
      ['total', MAX.total, '全体の上限'],
    ];
    c.drop = limits.find(([key, max]) => count(key) >= max)?.[2];
    if (!c.drop) for (const [key] of limits) counts.set(key, count(key) + 1);
  }
  return candidates;
};

export const rank = (entries: Entry[], published: Set<string>, rules: Rules) =>
  applyLimits(
    groupStories(entries, rules.topics)
      .map((g) => toCandidate(g, published, rules))
      .sort((a, b) => b.score - a.score || b.date.localeCompare(a.date)),
    rules.topics,
  );
