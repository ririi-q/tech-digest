import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { PATHS } from '../config.ts';
import type { Site } from '../lib/types.ts';
import { filterCss } from '../view/pages.ts';
import { itemIcon, itemLabel, topicIcon } from '../view/parts.ts';

export type File = [path: string, body: string | Buffer];

const LAYERS_ICON =
  '<path d="M12 2 1.5 7.5 12 13l10.5-5.500z"/><path d="m4 11.3-2.5 1.300L12 18l10.5-5.4-2.5-1.3-8 4.200z" opacity=".65"/><path d="m4 16.3-2.5 1.300L12 23l10.5-5.4-2.5-1.3-8 4.200z" opacity=".35"/>';

const hashed = (name: string, extension: string, body: string): File => [
  `${name}.${createHash('sha256').update(body).digest('hex').slice(0, 10)}.${extension}`,
  body,
];

export const styles = (site: Site) => {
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
  return hashed('style', 'css', css + filterCss(site));
};

export const script = () => {
  const js = stripTypeScriptTypes(fs.readFileSync(`${PATHS.root}src/client/app.ts`, 'utf8'));
  return hashed('app', 'js', `{${js.replace(/^\s+/gm, '').replace(/ {2,}/g, ' ')}}`);
};

export const staticFiles = () => fs.readdirSync(PATHS.assets).map((f): File => [f, fs.readFileSync(PATHS.assets + f)]);

export const icons = ({ topics }: Site) =>
  [...new Set(topics.flatMap((t) => t.icon ?? []))].map((name): File => {
    const path = name === 'layers' ? LAYERS_ICON : fs.readFileSync(`${PATHS.icons}${name}.svg`, 'utf8').match(/<path.*\/>/s)?.[0];
    return [`i/${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g id="i">${path}</g></svg>`];
  });

export const searchIndex = ({ topics, items }: Site): File[] => {
  const months = Map.groupBy(items, (i) => i.issue.id.slice(0, 7));
  return [
    ['x/t.json', JSON.stringify(topics.map((t) => ({ u: `/t/${t.id}/`, t: t.name, n: t.version || '技術', i: topicIcon(t) })))],
    ['x/months.json', JSON.stringify([...months.keys()])],
    ...[...months].map(
      ([month, list]): File => [
        `x/${month}.json`,
        JSON.stringify(list.map((i) => ({ u: i.url, t: i.title, n: itemLabel(i), s: i.summary, i: itemIcon(i) }))),
      ],
    ),
  ];
};
