import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import test from 'node:test';
import { build, root } from './build.ts';

const tracked = () =>
  execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && f !== 'package-lock.json' && fs.existsSync(root + f));
const read = (file: string) => fs.readFileSync(root + file, 'utf8');
const sources = (extension: string) => tracked().filter((f) => /^(src|test)\//.test(f) && f.endsWith(extension));

test('個人情報と秘密情報を含まない', () => {
  const pattern = new RegExp(
    ['/(?:Users|home)/\\w', '[\\w.+-]+@(?!users\\.noreply)[\\w-]+\\.(?:com|jp|net|org)\\b', 'gh[pousr]_\\w{20}', 'sk-\\w{20}'].join('|'),
  );
  for (const file of tracked().filter((f) => !f.endsWith('.png'))) assert.doesNotMatch(read(file), pattern, file);
});

test('コードにコメントを書かない', () => {
  for (const file of [...sources('.css'), ...sources('.ts')]) assert.doesNotMatch(read(file), /^\s*(\/\/|\/\*)|\s\/\/\s/m, file);
});

test('色・文字の大きさ・角丸は 1-tokens.css の値を使う', () => {
  for (const file of sources('.css').filter((f) => !f.endsWith('1-tokens.css'))) {
    assert.doesNotMatch(read(file), /#[\da-f]{3,8}\b(?=[;,) ])|font-size: [\d.]+px|border-radius: [\d.]+px/, file);
  }
});

test('使われていないスタイルと変数がない', () => {
  const { out } = build();
  const pages = fs.readdirSync(out, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.html'));
  const markup = [...pages.map((f) => fs.readFileSync(`${out}/${f}`, 'utf8')), ...sources('.ts').map(read)].join('\n');
  const used = new Set([...markup.matchAll(/class="([^"]+)"/g)].flatMap((m) => m[1].split(' ')));
  const css = sources('.css').map(read).join('\n');
  const selectors = css.replace(/\{[^{}]*\}/g, '{}').matchAll(/\.([a-z][\w-]*)/g);
  assert.deepEqual(
    [...new Set([...selectors].map((m) => m[1]))].filter((c) => !used.has(c)),
    [],
  );
  const defined = [...new Set([...css.matchAll(/(--[\w-]+):/g)].map((m) => m[1]))];
  assert.deepEqual(
    defined.filter((v) => !css.includes(`var(${v})`)),
    [],
  );
});
