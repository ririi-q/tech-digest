import assert from 'node:assert/strict';
import test from 'node:test';
import { type Entry, inScope } from '../src/collect/feed.ts';
import { isAllowed } from '../src/collect/fetch.ts';
import { kindOf, rank } from '../src/collect/rank.ts';
import { suggestDepth } from '../src/collect/review.ts';
import type { Event, Item, Source, Topic } from '../src/lib/types.ts';

const vite: Topic = { id: 'vite', name: 'Vite', cat: 'lib', depth: 'core', alias: ['Vite'], color: '#000' };
const taxonomy = { topics: [vite], kinds: {} };
const entry = (title: string, url = 'https://example.com/a', source: Partial<Source> = {}): Entry => ({
  title,
  url,
  at: Date.UTC(2026, 11, 30),
  points: 0,
  source: { id: 'A', url: '', tier: 1, cat: 'lib', topic: 'vite', ...source },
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

test('掲載済みと試験版を候補から外す', () => {
  assert.equal(rank([entry('Vite 9.0')], new Set(['https://example.com/a']), taxonomy)[0].drop, '掲載済み');
  assert.equal(rank([entry('v9.0.0-beta.1')], new Set(), taxonomy)[0].drop, '試験版');
});

test('対象の語がある収集元は、その語を含む項目に限る', () => {
  assert.equal(inScope(entry('AWS Lambda adds X', '', { only: 'Lambda' })), true);
  assert.equal(inScope(entry('Amazon Connect adds X', '', { only: 'Lambda' })), false);
});

test('記事の頻度から、追う深さの変更を提案する', () => {
  const months = Array.from({ length: 12 }, (_, i) => 100 + i);
  const events = (n: number): Event[] => Array.from({ length: n }, () => ({ at: 111, date: '', text: '', item: {} as Item }));
  const suggest = (depth: Topic['depth'], n: number) =>
    suggestDepth({ topics: [{ ...vite, depth }], timeline: new Map([['vite', events(n)]]), months });
  assert.deepEqual(suggest('wide', 3), [{ topic: 'vite', from: 'wide', to: 'watch' }]);
  assert.deepEqual(suggest('watch', 0), [{ topic: 'vite', from: 'watch', to: 'wide' }]);
  assert.deepEqual(suggest('watch', 1), []);
});
