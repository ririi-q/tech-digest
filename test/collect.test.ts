import assert from 'node:assert/strict';
import test from 'node:test';
import { type Entry, inScope, parseFeed } from '../src/collect/feed.ts';
import { isAllowed } from '../src/collect/fetch.ts';
import { looksOrganic } from '../src/collect/numbers.ts';
import { kindOf, rank } from '../src/collect/rank.ts';
import { suggestDepth } from '../src/collect/review.ts';
import type { Source, Topic } from '../src/lib/types.ts';

const vite: Topic = { id: 'vite', name: 'Vite', cat: 'lib', depth: 'core', alias: ['Vite'], color: '#000' };
const taxonomy = { topics: [vite], kinds: {}, categories: [] };
const entry = (title: string, url = 'https://example.com/a', source: Partial<Source> = {}): Entry => ({
  title,
  url,
  at: Date.UTC(2026, 11, 30),
  points: 0,
  source: { id: 'A', url: '', tier: 1, cat: 'lib', topic: 'vite', ...source },
});

test('星に比べてフォークが極端に少ないリポジトリを除外する', () => {
  assert.equal(looksOrganic({ stargazers_count: 3523, forks_count: 4 }), false);
  assert.equal(looksOrganic({ stargazers_count: 30_343, forks_count: 1498 }), true);
});

test('robots.txt で禁止された場所は読まない', () => {
  assert.equal(isAllowed('User-agent: *\nDisallow: /', '/feed'), false);
  assert.equal(isAllowed('User-agent: *\nDisallow: /a\nAllow: /a/feed', '/a/feed'), true);
  assert.equal(isAllowed('User-agent: GPTBot\nDisallow: /', '/feed'), true);
  assert.equal(isAllowed('User-agent: *\nDisallow: /*/*.atom', '/x/releases.atom'), false);
  assert.equal(isAllowed('', '/feed'), true);
});

test('題名から種類を判定する', () => {
  const expected = {
    'Announcing Rust 1.101.0': 'release',
    'v5.0.0': 'major',
    'v5.0.7': 'patch',
    'v8.0.0-beta.2': 'pre',
    'CVE-2026-1 in OpenSSL': 'security',
    'Deno Deploy sunset': 'eol',
    'A 26-year-old glibc bug that gives you root without a password': 'security',
  };
  for (const [title, kind] of Object.entries(expected)) assert.equal(kindOf(title), kind, title);
});

test('同じ版の話題を 1 件に統合し、収集元の数を点数に加える', () => {
  const entries = [entry('Vite 9.0 is out'), entry('vite v9.0', 'https://example.com/b', { id: 'B' })];
  const [first, ...others] = rank(entries, new Set(), taxonomy);
  assert.equal(others.length, 0);
  assert.equal(first.from.length, 2);
  assert.ok(first.why.includes('+2 ほか 1 件の収集元'));
});

test('別のリポジトリの同じ版を統合しない', () => {
  const release = (repo: string) => entry('v1.12.0', `https://github.com/${repo}/releases/tag/v1.12.0`, { id: repo });
  assert.equal(rank([release('a/a'), release('b/b')], new Set(), taxonomy).length, 2);
});

test('GitHub の変更履歴から題名と日付を取得する', () => {
  const body = JSON.stringify([
    { html_url: 'https://github.com/a/a/commit/1', commit: { message: 'feat: x\n\n詳細', committer: { date: '2026-12-30T00:00:00Z' } } },
  ]);
  const [first] = parseFeed(body, entry('').source);
  assert.equal(first.title, 'feat: x');
  assert.equal(first.at, Date.UTC(2026, 11, 30));
});

test('はてなブックマークの題名と件数を取得する', () => {
  const body =
    '<item rdf:about="a"><title>&#x30D6;&#12525;&#x30B0;</title><link>https://example.com/a</link><dc:date>2026-12-30T00:00:00Z</dc:date><hatena:bookmarkcount>210</hatena:bookmarkcount></item>';
  const [first] = parseFeed(body, entry('').source);
  assert.equal(first.title, 'ブログ');
  assert.equal(first.points, 210);
});

test('特集と宣伝の記事を候補から外す', () => {
  for (const title of ['The worst Vite breaches of 2026', 'Webinar: Vite 9.0', 'Vite 9.0 の勉強会の参加レポート'])
    assert.equal(rank([entry(title)], new Set(), taxonomy)[0].drop, '特集・宣伝の記事');
});

test('掲載済みと試験版を候補から外す', () => {
  assert.equal(rank([entry('Vite 9.0')], new Set(['https://example.com/a']), taxonomy)[0].drop, '掲載済み');
  assert.equal(rank([entry('v9.0.0-beta.1')], new Set(), taxonomy)[0].drop, '試験版');
});

test('話題だけの記事は、脆弱性・終了・大きな版に限る', () => {
  const signal = { signal: true, tier: 3 } as const;
  assert.equal(rank([entry('Why Vite is bad', undefined, signal)], new Set(), taxonomy)[0].drop, '話題だけで一次情報がない');
  assert.equal(rank([entry('CVE-2026-1 in Vite', undefined, signal)], new Set(), taxonomy)[0].drop, undefined);
});

test('対象の語がある収集元は、その語を含む項目に限る', () => {
  assert.equal(inScope(entry('AWS Lambda adds X', '', { only: 'Lambda' })), true);
  assert.equal(inScope(entry('Amazon Connect adds X', '', { only: 'Lambda' })), false);
});

test('記事の頻度から、追う深さの変更を提案する', () => {
  const suggest = (depth: Topic['depth'], n: number, first = '2026-01-01') =>
    suggestDepth([{ ...vite, depth }], new Map([['vite', Array(n).fill({ date: '2026-12-30' })]]), first, '2026-12-31');
  assert.deepEqual(suggest('wide', 3), [{ topic: 'vite', from: 'wide', to: 'watch' }]);
  assert.deepEqual(suggest('watch', 0), [{ topic: 'vite', from: 'watch', to: 'wide' }]);
  assert.deepEqual(suggest('watch', 1), []);
  assert.deepEqual(suggest('watch', 0, '2026-11-01'), []);
});

test('優先する分野の話題は、専門の媒体だけでも候補にする', () => {
  const media = (cat: string, topic?: string) => entry('Vite の設計を読む', undefined, { tier: 2, cat, topic });
  const design = { id: 'design', name: '', in: '', out: '', ask: [], color: '', icon: '', depth: 'core' as const };
  const ranked = (e: Entry, depth: Topic['depth'] = 'core') =>
    rank([e], new Set(), { topics: [{ ...vite, depth }], kinds: {}, categories: [design] })[0];
  assert.equal(ranked(media('lib', 'vite')).drop, undefined);
  assert.equal(ranked(media('lib', 'vite'), 'watch').drop, '点数が不足');
  assert.equal(ranked({ ...media('design'), title: '配色の設計を読む' }).drop, undefined);
  assert.equal(ranked(media('design', 'vite'), 'watch').drop, undefined);
  assert.equal(ranked({ ...media('infra'), title: '配色の設計を読む' }).drop, '点数が不足');
});

test('別の単語の一部を、技術の名前と判定しない', () => {
  const topicOf = (title: string) => rank([entry(title, undefined, { topic: undefined })], new Set(), taxonomy)[0].topic;
  assert.equal(topicOf('ViteOS 1.0 released'), undefined);
  assert.equal(topicOf('Vite の新しい設定'), 'vite');
});

test('体験記と聴講の報告を候補から外す', () => {
  for (const title of ['Vite のプラグインを作ってみた', '[レポート] Vite の本番運用 #conf'])
    assert.equal(rank([entry(title)], new Set(), taxonomy)[0].drop, '特集・宣伝の記事');
});

test('公式の、提供地域の追加だけの更新を候補から外す', () => {
  const dropOf = (title: string, source: Partial<Source> = {}) => rank([entry(title, undefined, source)], new Set(), taxonomy)[0].drop;
  for (const title of [
    'Amazon EC2 M8a instances now available in the Europe (London) Region',
    'Claude is now available on Amazon Bedrock in AWS GovCloud (US)',
    'Amazon S3 Files is now available in the AWS European Sovereign Cloud',
    'Amazon Q expands to three more Regions',
  ])
    assert.equal(dropOf(title), '提供地域の追加', title);
  for (const title of [
    'Claude now available on Amazon Bedrock with EU cross-Region inference',
    'AgentCore is now generally available in nine AWS Regions',
    'Amazon DynamoDB expands multi-Region strong consistency',
    'Exploit code available on GitHub for flaw in AWS Region selector',
    'AWS services unavailable in US-East region after power failure',
  ])
    assert.equal(dropOf(title), undefined, title);
  assert.equal(dropOf('AWS outage expands to more regions', { tier: 2 }), undefined);
});

test('事故のまとめと脆弱性の調査を、体験記と判定しない', () => {
  for (const title of ['不正アクセスについてまとめてみた', 'Vite の脆弱性を調べてみた', 'Vite を使ってみたい人へ'])
    assert.equal(rank([entry(title)], new Set(), taxonomy)[0].drop, undefined, title);
});
