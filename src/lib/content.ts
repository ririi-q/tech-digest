import fs from 'node:fs';
import { LIMIT, PATHS } from '../config.ts';
import { blocks, HEADING, inline, parse, plain } from './markdown.ts';
import type { Count, Format, Item, Numbers, RawItem, Reaction, Repos, Site, SiteInfo, Source, Tag, Taxonomy } from './types.ts';

export const ACTION: Tag = { id: 'action', name: '要対応', color: '#e0702a', icon: 'check', main: true };
export const VOICE: Tag = { id: 'voice', name: '発言', color: '#6b7280', icon: 'quote', main: true };

export const dayLabel = (date: string, latest = date) => {
  const [y, m, d] = date.split('-').map(Number);
  const weekday = '日月火水木金土'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${latest.startsWith(String(y)) ? '' : `${y}年`}${m}月${d}日 ${weekday}`;
};

export const asOf = (date: string, latest: string) => `${dayLabel(date, latest).split(' ')[0]} 時点`;

const countsOf = (url = '', { hatena = 0, hn = 0, thread, stars = 0, date = '' }: Reaction = {}): Count[] =>
  [
    { name: 'はてなブックマーク', short: 'はてブ', value: hatena, url: `https://b.hatena.ne.jp/entry/s/${url.replace('https://', '')}`, date },
    { name: 'Hacker News', short: 'HN', value: hn, url: `https://news.ycombinator.com/item?id=${thread}`, date },
    { name: 'GitHub の星', short: '★', value: stars, url, date },
  ].filter((c) => c.value);

const GLOSSARY = '用語';

const formatErrors = (body: string[], formats: Format[]) => {
  const names = body.filter((l) => l.startsWith(HEADING)).map((l) => l.slice(HEADING.length));
  const format = formats.find((f) => Object.keys(f.sections)[0] === names[0]);
  if (!format) return [`最初の見出しは「${formats.map((f) => Object.keys(f.sections)[0]).join('」「')}」のどれかに限る`];
  const expected = Object.keys(format.sections);
  const actual = names.at(-1) === GLOSSARY ? names.slice(0, -1) : names;
  const filled = body.filter((l) => l.trim());
  const empty = names.filter((name) => (filled[filled.indexOf(HEADING + name) + 1] ?? HEADING).startsWith(HEADING));
  const length = body.filter((l) => !l.startsWith(HEADING)).join('').length;
  return [
    ...(actual.join() === expected.join() ? [] : [`「${format.name}」の見出しは「${expected.join('、')}」の順に限る（末尾の「${GLOSSARY}」は任意）`]),
    ...empty.map((name) => `「${name}」に本文がない`),
    ...(length < LIMIT.bodyCharacters ? [`本文が ${length} 文字しかない（${LIMIT.bodyCharacters} 文字以上）`] : []),
  ];
};

const isDate = (s: string) => {
  const at = Date.parse(`${s}T00:00:00Z`);
  return /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(at) && new Date(at).toISOString().startsWith(s);
};

export const loadSite = (errors: string[]): Site => {
  const read = (file: string) => fs.readFileSync(PATHS.content + file, 'utf8');
  const json = <T>(file: string) => JSON.parse(read(file)) as T;
  const { categories, topics } = json<Taxonomy>('taxonomy.json');
  const numbers = json<Numbers>('numbers.json');
  const notes = json<Record<string, string>>('notes.json');
  const { date: countedOn, repos } = json<Repos>('repos.json');
  const formats = json<Format[]>('formats.json');
  const mains = categories.map(({ id, name, color, icon }): Tag => ({ id, name, color, icon, main: true }));
  const tags: Tag[] = [ACTION, VOICE, ...mains, ...topics];
  const byId = new Map(tags.map((t) => [t.id, t]));
  const parents = new Map(topics.map((t) => [t.id, t.cat]));
  checkTags(tags, parents, errors);
  for (const { id, depth } of [...topics, ...categories.filter((c) => c.depth)])
    if (!DEPTHS.includes(depth as string)) errors.push(`taxonomy.json：${id} の depth「${depth}」は core・watch・wide のどれでもない`);

  const faceOf = (ids: string[]) => byId.get(ids.find((id) => parents.has(id)) || ids[0]) || VOICE;

  const loadItem = (raw: RawItem, date: string): Item => {
    const bad = (message: string) => errors.push(`${date}.md「${raw.title}」：${message}`);
    const field = (prefix: string) =>
      raw.body
        .filter((l) => l.startsWith(prefix))
        .map((l) => l.slice(prefix.length))
        .join('');
    const sourceText = field('出典：');
    const [target, todo = ''] = field('対応：').split(' | ');
    const body = raw.body.filter((l) => !/^(出典|未確認|対応)：/.test(l));
    const ids = new Set([...(target ? [ACTION.id] : []), ...raw.tags.map((id) => parents.get(id) ?? id), ...raw.tags]);
    for (const id of raw.tags) if (!byId.has(id)) bad(`タグ「${id}」は taxonomy.json にない`);
    const own = tags.filter((t) => ids.has(t.id));
    const links = [...sourceText.matchAll(/\]\((https:\/\/[^\s)]+)\)/g)].map((m) => m[1]);
    const item: Item = {
      url: `/${date}/${raw.slug}/`,
      title: raw.title,
      date,
      tags: own,
      face: faceOf(raw.tags),
      action: target ? { target, todo } : undefined,
      unverified: field('未確認：'),
      html: blocks(body),
      sources: inline(sourceText),
      summary: plain(body.find((l) => l.trim() && !/^(```|\||#|- |\d+\. )/.test(l)) || ''),
      counts: countsOf(links[0], numbers[links[0]]),
    };
    const urls = links.map((url) => new URL(url));
    const onlyX = urls.length > 0 && urls.every((u) => u.hostname === 'x.com');
    const rules: [broken: boolean, message: string][] = [
      [!/^[a-z0-9-]+$/.test(raw.slug), `URL「${raw.slug}」に使えるのは、英小文字・数字・ハイフンに限る`],
      [!urls.length, '出典がない'],
      [urls.some((u) => u.hostname === 'x.com' && !/\/(status|article)\/\d+/.test(u.pathname)), 'X の出典が、投稿ではなくプロフィールになっている'],
      [onlyX && !own.includes(VOICE) && !item.unverified, 'X の投稿だけが出典なのに、未確認の行がない'],
      [!item.summary, '最初の段落がない'],
      [!own.some((t) => t.main && t !== ACTION && t !== VOICE), '大きなタグが付いていない'],
      [Boolean(target) && !todo, '対応の行は「対応：対象 | 作業」の形に限る'],
    ];
    for (const message of [...rules.flatMap(([broken, text]) => (broken ? [text] : [])), ...formatErrors(body, formats)]) bad(message);
    return item;
  };

  const days = fs.readdirSync(`${PATHS.content}posts`).filter((f) => f.endsWith('.md'));
  const items = days
    .sort()
    .reverse()
    .flatMap((file) => {
      const date = file.replace('.md', '');
      if (!isDate(date)) errors.push(`${file}：ファイル名は「年-月-日.md」に限る`);
      const loaded = parse(read(`posts/${file}`)).map((raw) => loadItem(raw, date));
      if (!loaded.length) errors.push(`${file}：記事がない`);
      return loaded.sort((a, b) => Number(Boolean(b.action)) - Number(Boolean(a.action)));
    });
  const byTag = new Map(tags.map((t): [string, Item[]] => [t.id, []]));
  for (const item of items) for (const t of item.tags) byTag.get(t.id)?.push(item);

  return {
    info: json<SiteInfo>('site.json'),
    categories,
    topics,
    sources: json<Source[]>('sources.json'),
    tags: tags.filter((t) => byTag.get(t.id)?.length),
    items,
    byTag,
    latest: items[0]?.date || '',
    repos: { date: countedOn, list: repos.flatMap((r) => (notes[r.name] ? [{ ...r, note: notes[r.name] }] : [])) },
  };
};

const DEPTHS = ['core', 'watch', 'wide'];
const checkTags = (tags: Tag[], parents: Map<string, string>, errors: string[]) => {
  const bad = (message: string) => errors.push(`taxonomy.json：${message}`);
  const mains = new Set(tags.filter((t) => t.main).map((t) => t.id));
  if (new Set(tags.map((t) => t.id)).size !== tags.length) bad('タグの id が重複している');
  for (const [id, parent] of parents) if (!mains.has(parent)) bad(`${id} の大きなタグ「${parent}」がない`);
  for (const t of tags) {
    if (t.icon && !fs.existsSync(`${PATHS.icons}${t.icon}.svg`)) bad(`${t.id} のアイコン ${t.icon}.svg がない`);
    if (!t.icon && !t.letter && !t.main) bad(`${t.id} にアイコンも文字もない`);
  }
};
