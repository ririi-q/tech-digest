import fs from 'node:fs';
import { PATHS } from '../config.ts';
import { blocks, inline, parse, plain } from './markdown.ts';
import type { Cover, Deadline, Event, Issue, Item, RawItem, Section, Site, SiteInfo, Source, State, Taxonomy, Topic, Urgent } from './types.ts';

const VOICE = '発言';
const TRY = '試す';
const EXTRA_SECTIONS = ['先に対応するもの', VOICE, TRY];

export const monthIndex = (text: string, year: number, maxMonth = 12) => {
  const y = text.match(/(\d{4})年/);
  const pattern = /(\d+)月(?:(\d+)日)?(?:〜(\d+)日)?(?:・(\d+)日)?(下旬)?/g;
  const m = [...text.replace(/\d{4}年/g, '').matchAll(pattern)].at(-1);
  if (!m) return y ? +y[1] * 12 : 0;
  const month = +m[1];
  const day = +(m[4] || m[3] || m[2] || (m[5] ? 25 : 0));
  const base = y ? +y[1] : year - Number(month > maxMonth);
  return base * 12 + month - 1 + day / 32;
};

const issueLabels = (y: number, m?: number, d?: number) => {
  if (m && d) {
    const weekday = '日月火水木金土'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return { label: `${y}年${m}月${d}日`, short: `${m}月${d}日 ${weekday}` };
  }
  return m ? { label: `${y}年${m}月のまとめ`, short: `${m}月のまとめ` } : { label: `${y}年のまとめ`, short: `${y}年のまとめ` };
};

export const loadSite = (errors: string[]): Site => {
  const read = (file: string) => fs.readFileSync(PATHS.content + file, 'utf8');
  const json = <T>(file: string) => JSON.parse(read(file)) as T;
  const { categories, statuses, topics: defined } = json<Taxonomy>('taxonomy.json');
  const sources = json<Source[]>('sources.json');
  const manual = json<{ now: Urgent[]; due: { date: string; topic: string; text: string }[] }>('deadlines.json');
  const state = fs.existsSync(`${PATHS.content}state.json`) ? json<State>('state.json') : {};

  const topics: Topic[] = defined.map((t) => ({ ...t, version: state[t.id]?.version || t.version }));
  const topicById = new Map(topics.map((t) => [t.id, t]));
  const sectionNames = new Set([...categories.map((c) => c.name), ...EXTRA_SECTIONS]);
  checkTaxonomy(topics, new Set(categories.map((c) => c.id)), errors);

  const loadItem = (raw: RawItem, section: string, issue: Issue, where: string): Item => {
    const [y, m = 12, d = 31] = issue.id.split('-').map(Number);
    const field = (prefix: string) =>
      raw.body
        .filter((l) => l.startsWith(prefix))
        .map((l) => l.slice(prefix.length))
        .join('');
    const sourceText = field('出典：');
    const body = raw.body.filter((l) => !/^(出典|未確認)：/.test(l));
    const item: Item = {
      url: `${issue.url}${raw.slug}/`,
      title: raw.title,
      date: raw.date,
      status: raw.status,
      topics: raw.topics.flatMap((id) => {
        const topic = topicById.get(id);
        if (!topic) errors.push(`${where}：技術「${id}」は taxonomy.json にない`);
        return topic ?? [];
      }),
      unverified: field('未確認：'),
      html: blocks(body),
      sources: inline(sourceText),
      summary: plain(body.find((l) => l.trim() && !/^(```|\||- |\d+\. )/.test(l)) || ''),
      issue,
      isVoice: section === VOICE,
      at: monthIndex(raw.date, y, m) || y * 12 + m - 1 + d / 32,
    };
    for (const message of checkItem(raw, section, issue, sourceText, item)) errors.push(`${where}：${message}`);
    return item;
  };

  const checkItem = (raw: RawItem, section: string, issue: Issue, sourceText: string, item: Item) => {
    const urls = [...sourceText.matchAll(/\]\((https:\/\/[^\s)]+)\)/g)].map((m) => new URL(m[1]));
    const onlyX = urls.length > 0 && urls.every((u) => u.hostname === 'x.com');
    const [y, m = 12, d = 31] = issue.id.split('-').map(Number);
    const rules: [broken: boolean, message: string][] = [
      [!urls.length, '出典がない'],
      [urls.some((u) => u.hostname === 'x.com' && !/\/(status|article)\/\d+/.test(u.pathname)), 'X の出典が、投稿ではなくプロフィールになっている'],
      [onlyX && !item.isVoice && !item.unverified, 'X の投稿だけが出典なのに、未確認の行がない'],
      [!item.summary, '最初の段落がない'],
      [section !== TRY && !raw.date.includes('月'), `日付「${raw.date}」を読み取れない`],
      [item.at > y * 12 + m - 1 + d / 32, `日付「${raw.date}」が号の日付より後になっている`],
      [section !== TRY && !item.isVoice && !statuses.includes(raw.status), `状態「${raw.status}」は taxonomy.json にない`],
    ];
    return rules.filter(([broken]) => broken).map(([, message]) => message);
  };

  const loadIssue = (file: string): Issue => {
    const bad = (message: string) => errors.push(`${file}：${message}`);
    const name = /^(\d{4})(?:-(\d\d))?(?:-(\d\d))?(-summary)?\.md$/.exec(file);
    if (!name || Boolean(name[3]) === Boolean(name[4])) bad('ファイル名は「年-月-日.md」か「年-月-summary.md」か「年-summary.md」に限る');
    const { meta, sections } = parse(read(`posts/${file}`));
    const id = file.replace(/(-summary)?\.md$/, '');
    const [year, m, d] = id.split('-').map(Number);
    const kind = (['year', 'month', 'day'] as const)[id.split('-').length - 1];
    if (!meta.title || !meta.lead) bad('title と lead が必要');
    const issue: Issue = {
      url: `/${id}/`,
      id,
      year,
      kind,
      ...issueLabels(year, m, d),
      title: meta.title || '',
      lead: meta.lead || '',
      sections: [],
      items: [],
    };
    const slugs = new Set<string>();
    issue.sections = sections.map((s): Section => {
      const linked = s.items.filter((i) => i.slug);
      if (!sectionNames.has(s.name) && (kind === 'day' || linked.length)) bad(`章「${s.name}」は taxonomy.json にない`);
      const items = linked.map((raw) => {
        const where = `${file}「${raw.title}」`;
        if (slugs.has(raw.slug)) errors.push(`${where}：URL「${raw.slug}」が重複している`);
        slugs.add(raw.slug);
        return loadItem(raw, s.name, issue, where);
      });
      return { name: s.name, body: s.body, items };
    });
    issue.items = issue.sections.flatMap((s) => s.items);
    const covers = issue.items.filter((i) => i.topics[0] && !i.isVoice).map(({ url, title, topics: [topic] }): Cover => ({ url, title, topic }));
    const topic = topicById.get(meta.cover);
    issue.cover = meta.cover ? covers.find((c) => c.url.endsWith(`/${meta.cover}/`)) : covers[0];
    if (topic) issue.cover ??= { url: `/t/${topic.id}/`, title: topic.name, topic };
    if (meta.cover && !issue.cover) bad(`cover「${meta.cover}」の記事も技術もない`);
    return issue;
  };

  const sortKey = (i: Issue) => i.id.padEnd(10, '-00');
  const issues = fs
    .readdirSync(`${PATHS.content}posts`)
    .filter((f) => f.endsWith('.md'))
    .map(loadIssue)
    .sort((a, b) => (sortKey(a) < sortKey(b) ? 1 : -1));
  const items = issues.flatMap((i) => i.items);
  const current = issues.find((i) => i.kind === 'day') || issues[0];
  const [year, month] = current.id.split('-').map(Number);
  const now = year * 12 + (month || 12) - 1;

  return {
    info: json<SiteInfo>('site.json'),
    categories,
    topics,
    sources,
    issues,
    items,
    current,
    year,
    months: Array.from({ length: 12 }, (_, i) => now - 11 + i),
    timeline: buildTimeline(topics, items, year),
    urgent: manual.now,
    deadlines: buildDeadlines(manual.due, state, topicById, year),
  };
};

const checkTaxonomy = (topics: Topic[], categories: Set<string>, errors: string[]) => {
  const bad = (message: string) => errors.push(`taxonomy.json：${message}`);
  if (new Set(topics.map((t) => t.id)).size !== topics.length) bad('技術の id が重複している');
  for (const t of topics) {
    if (!categories.has(t.cat)) bad(`${t.id} の分野「${t.cat}」がない`);
    if (t.icon && t.icon !== 'layers' && !fs.existsSync(`${PATHS.icons}${t.icon}.svg`)) bad(`${t.id} のアイコン ${t.icon}.svg がない`);
    if (!t.icon && !t.letter) bad(`${t.id} にアイコンも文字もない`);
  }
};

const buildTimeline = (topics: Topic[], items: Item[], year: number) => {
  const timeline = new Map<string, Event[]>(
    topics.map((t) => [t.id, (t.history || []).map(([date, text]) => ({ at: monthIndex(date, year), date: date.replace(`${year}年`, ''), text }))]),
  );
  for (const item of items) {
    const past = item.at < year * 12 ? `${Math.floor(item.at / 12)}年` : '';
    const date = past + (item.date.includes('月') ? item.date.replace(/、.*/, '') : item.issue.short.replace(/ .*/, ''));
    for (const t of item.topics) timeline.get(t.id)?.push({ at: item.at, date, text: item.title, item });
  }
  for (const events of timeline.values()) events.sort((a, b) => b.at - a.at);
  return timeline;
};

const buildDeadlines = (manual: { date: string; topic: string; text: string }[], state: State, topics: Map<string, Topic>, year: number) => {
  const all: Deadline[] = manual.map((x) => ({ ...x, at: monthIndex(x.date, year) }));
  for (const [topic, { due }] of Object.entries(state)) {
    for (const { date, cycle } of due) {
      const [y, m, d] = date.split('-').map(Number);
      all.push({ at: y * 12 + m - 1 + d / 32, date: `${y}年${m}月${d}日`, topic, text: `${topics.get(topic)?.name} ${cycle} のサポート終了` });
    }
  }
  return all.filter((x, i) => all.findIndex((y) => y.topic === x.topic && Math.floor(y.at) === Math.floor(x.at)) === i).sort((a, b) => a.at - b.at);
};
