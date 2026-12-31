import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const root = new URL('../', import.meta.url).pathname;
export const SITE_URL = 'https://tech-digest.test';

const temporary: string[] = [];
process.on('exit', () => {
  for (const directory of temporary) fs.rmSync(directory, { recursive: true, force: true });
});

export const temporaryDirectory = () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tech-digest-'));
  temporary.push(directory);
  return directory;
};

export const copyContent = () => {
  const content = temporaryDirectory();
  fs.cpSync(`${root}content`, content, { recursive: true });
  const file = `${content}/site.json`;
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, 'utf8')), url: SITE_URL }));
  return content;
};

export const article = (lead = '本文。') =>
  [
    lead,
    ...['影響', '対象', '原因', '対処'].map(
      (name) => `#### ${name}\n\n${'設定を変えずに使える。以前の版との違いは、起動の順序と既定の値。'.repeat(4)}`,
    ),
  ].join('\n\n');

export const pagesIn = (out: string) =>
  fs
    .readdirSync(out, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('index.html'))
    .map((f) => (f === 'index.html' ? '/' : `/${path.dirname(f)}/`));

export const articlesIn = (out: string) => pagesIn(out).filter((url) => /^\/\d{4}[^/]*\/[^/]+\/$/.test(url));

export const build = (content = copyContent()) => {
  const out = temporaryDirectory();
  const args = ['--disable-warning=ExperimentalWarning', `${root}src/build.ts`];
  const { status, stderr } = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, CONTENT: `${content}/`, OUT: `${out}/` } });
  return { ok: status === 0, errors: stderr, out };
};
