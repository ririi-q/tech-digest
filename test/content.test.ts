import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { article, build, copyContent } from './build.ts';

const SOURCE = '出典：[公式](https://example.com/a)';
const post = ({ heading = '見出し | rust | a', body = `${article()}\n\n${SOURCE}` } = {}) => `### ${heading}\n\n${body}\n`;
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
  const { out } = buildWith(`${post()}\n${post({ heading: '急ぎ | rust | b', body: `${article()}\n\n対応：全員 | 更新\n${SOURCE}` })}`);
  const day = fs.readFileSync(`${out}/2027-01-02/index.html`, 'utf8');
  assert.ok(day.indexOf('/b/"') < day.indexOf('/a/"'));
  assert.match(fs.readFileSync(`${out}/t/action/index.html`, 'utf8'), /急ぎ/);
});

test('外部のリンクを新しいタブで開く', () => {
  const { out } = buildWith(post({ body: `${article('本文 [外部](https://example.com/b) と [内部](/t/ai/)。')}\n\n${SOURCE}` }));
  const links = fs.readFileSync(`${out}/2027-01-02/a/index.html`, 'utf8').match(/<a [^>]*href="https:[^>]*>/g) || [];
  assert.ok(links.length > 2);
  for (const link of links) assert.match(link, /target="_blank"/);
});

const withNumbers = () => {
  const content = copyContent();
  const write = (file: string, data: unknown) => fs.writeFileSync(`${content}/${file}`, JSON.stringify(data));
  fs.writeFileSync(`${content}/posts/2027-01-02.md`, post({ body: `${article()}\n\n${SOURCE}、[補足](https://example.com/b)` }));
  write('numbers.json', {
    'https://example.com/a': { hatena: 1234, hn: 56, thread: '7', date: '2027-01-02' },
    'https://example.com/b': { hatena: 9999 },
  });
  write('notes.json', { 'a/shown': '説明', 'a/excluded': '' });
  const repo = { stars: 9876, created: '2027-01-01', language: 'Rust' };
  write('repos.json', { date: '2027-01-02', repos: ['a/shown', 'a/excluded', 'a/unknown'].map((name) => ({ ...repo, name })) });
  return build(content);
};

test('最初の出典の反響の数だけを、一覧と記事に表示する', () => {
  const { out } = withNumbers();
  assert.match(fs.readFileSync(`${out}/2027-01-02/index.html`, 'utf8'), /はてブ 1,234/);
  assert.doesNotMatch(fs.readFileSync(`${out}/2027-01-02/index.html`, 'utf8'), /9,999/);
  const item = fs.readFileSync(`${out}/2027-01-02/a/index.html`, 'utf8');
  assert.match(item, /b\.hatena\.ne\.jp\/entry\/s\/example\.com\/a/);
  assert.match(item, /item\?id=7/);
});

test('説明を付けたリポジトリだけを掲載する', () => {
  const { out } = withNumbers();
  const page = fs.readFileSync(`${out}/repos/index.html`, 'utf8');
  assert.match(page, /a\/shown/);
  assert.doesNotMatch(page, /a\/(excluded|unknown)/);
});

const REJECTED: [name: string, text: string, message: RegExp, file?: string][] = [
  ['出典なし', post({ body: '本文。' }), /出典がない/],
  ['X だけの出典で未確認の行なし', post({ body: '本文。\n\n出典：[投稿](https://x.com/a/status/1)' }), /未確認の行がない/],
  ['X のプロフィールへの出典', post({ body: '本文。\n\n出典：[人](https://x.com/a)\n未確認：全体' }), /投稿ではなくプロフィール/],
  ['構成にない見出し', post({ body: `${article().replace('影響', '概要')}\n\n${SOURCE}` }), /最初の見出し/],
  ['見出しの不足', post({ body: `${article().replace('#### 原因', '')}\n\n${SOURCE}` }), /の順に限る/],
  ['本文のない見出し', post({ body: `${article()}\n\n#### 用語\n\n${SOURCE}` }), /「用語」に本文がない/],
  ['短い本文', post({ body: `${article().replaceAll('設定', '').slice(0, 300)}\n\n${SOURCE}` }), /文字しかない/],
  ['知らないタグ', post({ heading: '見出し | nazo | a' }), /タグ「nazo」/],
  ['大きなタグなし', post({ heading: '見出し | voice | a' }), /大きなタグが付いていない/],
  ['作業のない対応', post({ body: `${article()}\n\n対応：全員\n${SOURCE}` }), /対応の行/],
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

test('優先度の誤記を検出する', () => {
  const content = copyContent();
  const file = `${content}/taxonomy.json`;
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('"depth": "core"', '"depth": "Core"'));
  const { ok, errors } = build(content);
  assert.equal(ok, false);
  assert.match(errors, /depth「Core」/);
});
