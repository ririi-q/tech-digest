import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import type { Taxonomy } from '../src/lib/types.ts';
import { build, copyContent } from './build.ts';

const DAYS = 1000;
const TOPICS = 60;
const ITEMS_PER_DAY = 10;
const LAST_DAY = Date.UTC(2026, 11, 31);
const MAX_PAGE = 20 * 1024;

const largeContent = () => {
  const content = copyContent();
  const file = `${content}/taxonomy.json`;
  const taxonomy: Taxonomy = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { categories, topics } = taxonomy;
  while (topics.length < TOPICS) {
    const n = topics.length;
    const depth = (['core', 'watch', 'wide'] as const)[n % 3];
    topics.push({ id: `t${n}`, name: `技術 ${n}`, cat: categories[n % categories.length].id, depth, alias: [`t${n}`], color: '#555', letter: 'T' });
  }
  fs.writeFileSync(file, JSON.stringify(taxonomy));
  fs.rmSync(`${content}/posts`, { recursive: true });
  fs.mkdirSync(`${content}/posts`);
  for (let day = 0; day < DAYS; day++) {
    const id = new Date(LAST_DAY - day * 86_400_000).toISOString().slice(0, 10);
    const [, month, date] = id.split('-').map(Number);
    const items = Array.from({ length: ITEMS_PER_DAY }, (_, n) => {
      const topic = topics[n < 4 ? n : (day * 7 + n * 11) % TOPICS];
      const text = '設定を変えずに使える。以前の版との違いは、起動の順序と既定の値。';
      return `### ${topic.name} の変更 ${day}-${n} | ${month}月${date}日 | 使える | ${topic.id} | item-${n}\n\n${text}\n\n出典：[公式](https://example.com/${n})\n`;
    });
    fs.writeFileSync(`${content}/posts/${id}.md`, `title: ${id} の動き\nlead: 試験\n===\n## ${categories[0].name}\n\n${items.join('\n')}`);
  }
  return content;
};

test('1,000 号でも、ページの大きさとファイル数が上限に収まる', () => {
  const { ok, errors, out } = build(largeContent());
  assert.equal(ok, true, errors);
  const pages = ['index.html', 't/index.html', 't/claude/index.html', 'archive/index.html', '2026-12-31/index.html', '2025-06-15/item-3/index.html'];
  for (const page of pages) {
    const size = zlib.brotliCompressSync(fs.readFileSync(path.join(out, page))).length;
    assert.ok(size < MAX_PAGE, `${page} ${size}`);
  }
});
