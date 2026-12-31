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

export const build = (content = copyContent()) => {
  const out = temporaryDirectory();
  const args = ['--disable-warning=ExperimentalWarning', `${root}src/build.ts`];
  const { status, stderr } = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, CONTENT: `${content}/`, OUT: `${out}/` } });
  return { ok: status === 0, errors: stderr, out };
};
