import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { build, copyContent } from './build.ts';

const SOURCE = '出典：[公式](https://example.com/a)';
const post = ({ heading = '見出し | rust | a', body = `本文。\n\n${SOURCE}` } = {}) => `### ${heading}\n\n${body}\n`;
const buildWith = (text: string, file = '2027-01-02.md') => {
  const content = copyContent();
  fs.writeFileSync(`${content}/posts/${file}`, text);
  return build(content);
};

test('正しい記事を生成する', () => {
  const { ok, errors } = buildWith(post());
  assert.equal(ok, true, errors);
});

test('対応の行から「要対応」を付け、その日の先頭に並べる', () => {
  const { out } = buildWith(`${post()}\n${post({ heading: '急ぎ | rust | b', body: `本文。\n\n対応：全員 | 更新\n${SOURCE}` })}`);
  const day = fs.readFileSync(`${out}/2027-01-02/index.html`, 'utf8');
  assert.ok(day.indexOf('/b/"') < day.indexOf('/a/"'));
  assert.match(fs.readFileSync(`${out}/t/action/index.html`, 'utf8'), /急ぎ/);
});

test('外部のリンクを新しいタブで開く', () => {
  const { out } = buildWith(post({ body: `本文 [外部](https://example.com/b) と [内部](/t/ai/)。\n\n${SOURCE}` }));
  const links = fs.readFileSync(`${out}/2027-01-02/a/index.html`, 'utf8').match(/<a [^>]*href="https:[^>]*>/g) || [];
  assert.ok(links.length > 2);
  for (const link of links) assert.match(link, /target="_blank"/);
});

const REJECTED: [name: string, text: string, message: RegExp, file?: string][] = [
  ['出典なし', post({ body: '本文。' }), /出典がない/],
  ['X だけの出典で未確認の行なし', post({ body: '本文。\n\n出典：[投稿](https://x.com/a/status/1)' }), /未確認の行がない/],
  ['X のプロフィールへの出典', post({ body: '本文。\n\n出典：[人](https://x.com/a)\n未確認：全体' }), /投稿ではなくプロフィール/],
  ['知らないタグ', post({ heading: '見出し | nazo | a' }), /タグ「nazo」/],
  ['大きなタグなし', post({ heading: '見出し | voice | a' }), /大きなタグが付いていない/],
  ['作業のない対応', post({ body: `本文。\n\n対応：全員\n${SOURCE}` }), /対応の行/],
  ['壊れた内部リンク', post({ body: `[前](/2020-01-01/x/)\n\n${SOURCE}` }), /リンク切れ/],
  ['URL の重複', `${post()}\n${post()}`, /重複/],
  ['URL の誤り', post({ heading: '見出し | rust' }), /英小文字/],
  ['記事のない日', '', /記事がない/],
  ['存在しない日付', post(), /ファイル名/, '2027-02-30.md'],
];

for (const [name, text, message, file] of REJECTED) {
  test(`生成を中止する：${name}`, () => {
    const { ok, errors } = buildWith(text, file);
    assert.equal(ok, false);
    assert.match(errors, message);
  });
}
