import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { build, copyContent } from './build.ts';

const SOURCE = '出典：[公式](https://example.com/a)';
const post = ({
  heading = '見出し | 1月2日 | 使える | rust | a',
  section = '開発',
  body = `本文。\n\n${SOURCE}`,
  head = 'title: 題\nlead: 要約',
} = {}) => `${head}\n===\n## ${section}\n\n### ${heading}\n\n${body}\n`;
const buildWith = (text: string, file = '2027-01-02.md') => {
  const content = copyContent();
  fs.writeFileSync(`${content}/posts/${file}`, text);
  return build(content);
};

test('正しい記事を生成する', () => {
  const { ok, errors } = buildWith(post());
  assert.equal(ok, true, errors);
});

const REJECTED: [name: string, text: string, message: RegExp, file?: string][] = [
  ['出典なし', post({ body: '本文。' }), /出典がない/],
  ['X だけの出典で未確認の行なし', post({ body: '本文。\n\n出典：[投稿](https://x.com/a/status/1)' }), /未確認の行がない/],
  ['X のプロフィールへの出典', post({ body: '本文。\n\n出典：[人](https://x.com/a)\n未確認：全体' }), /投稿ではなくプロフィール/],
  ['知らない章', post({ section: '宇宙' }), /章「宇宙」/],
  ['知らない技術', post({ heading: '見出し | 1月2日 | 使える | nazo | a' }), /技術「nazo」/],
  ['知らない状態', post({ heading: '見出し | 1月2日 | すごい | rust | a' }), /状態「すごい」/],
  ['読み取れない日付', post({ heading: '見出し | 先日 | 使える | rust | a' }), /日付「先日」/],
  ['号より後の日付', post({ heading: '見出し | 1月3日 | 使える | rust | a' }), /後になっている/],
  ['壊れた内部リンク', post({ body: `[前](#2020-01-01)\n\n${SOURCE}` }), /リンク切れ/],
  ['URL の重複', `${post()}\n### 別 | 1月2日 | 使える | rust | a\n\n本文。\n\n${SOURCE}\n`, /重複/],
  ['要約なし', post({ head: 'title: 題' }), /title と lead/],
  ['存在しない表紙', post({ head: 'title: 題\nlead: 要約\ncover: zzz' }), /cover「zzz」/],
  ['ファイル名の誤り', post(), /ファイル名/, '2027-01.md'],
];

for (const [name, text, message, file] of REJECTED) {
  test(`生成を中止する：${name}`, () => {
    const { ok, errors } = buildWith(text, file);
    assert.equal(ok, false);
    assert.match(errors, message);
  });
}
