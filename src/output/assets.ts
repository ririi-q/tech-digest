import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { PATHS } from '../config.ts';
import type { Site } from '../lib/types.ts';
import { ALL, icon, REPOS } from '../view/parts.ts';

export type File = [path: string, body: string | Buffer];

const hashed = (name: string, extension: string, body: string): File => [
  `${name}.${createHash('sha256').update(body).digest('hex').slice(0, 10)}.${extension}`,
  body,
];

export const styles = () => {
  const directory = `${PATHS.root}src/styles/`;
  const css = fs
    .readdirSync(directory)
    .sort()
    .map((f) => fs.readFileSync(directory + f, 'utf8'))
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/ ?([{};,]) ?/g, '$1')
    .replace(/: /g, ':')
    .replace(/;}/g, '}');
  return hashed('style', 'css', css);
};

export const script = () => {
  const js = stripTypeScriptTypes(fs.readFileSync(`${PATHS.root}src/client/app.ts`, 'utf8'));
  return hashed('app', 'js', `{${js.replace(/^\s+/gm, '').replace(/ {2,}/g, ' ')}}`);
};

export const staticFiles = () => fs.readdirSync(PATHS.assets).map((f): File => [f, fs.readFileSync(PATHS.assets + f)]);

export const icons = ({ tags }: Site) =>
  [...new Set([ALL, REPOS, ...tags].flatMap((t) => t.icon ?? []))].map((name): File => {
    const path = fs.readFileSync(`${PATHS.icons}${name}.svg`, 'utf8').match(/<path.*\/>/s)?.[0];
    return [`i/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g id="i">${path}</g></svg>`];
  });

export const searchIndex = ({ tags, items }: Site): File[] => {
  const months = Map.groupBy(items, (i) => i.date.slice(0, 7));
  return [
    ['x/t.json', JSON.stringify(tags.map((t) => ({ u: `/t/${t.id}/`, t: t.name, n: 'タグ', i: icon(t) })))],
    ['x/months.json', JSON.stringify([...months.keys()])],
    ...[...months].map(
      ([month, list]): File => [
        `x/${month}.json`,
        JSON.stringify(list.map((i) => ({ u: i.url, t: i.title, n: i.tags.map((t) => t.name).join('、'), s: i.summary, i: icon(i.face) }))),
      ],
    ),
  ];
};
