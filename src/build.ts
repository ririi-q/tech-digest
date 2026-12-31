import fs from 'node:fs';
import path from 'node:path';
import { LIMIT, PATHS } from './config.ts';
import { loadSite } from './lib/content.ts';
import type { Page } from './lib/types.ts';
import { type File, icons, script, searchIndex, staticFiles, styles } from './output/assets.ts';
import { document, headers } from './output/document.ts';
import { feeds } from './output/feeds.ts';
import { buildPages } from './view/pages.ts';

const filePath = (p: Page) => (p.url.endsWith('/') ? `${p.url}index.html` : p.url).slice(1);

const findErrors = (pages: Page[], files: Map<string, string | Buffer>) => {
  const broken = pages.flatMap((p) =>
    [...p.html.matchAll(/(?:href|src)="\/([^"#]*)["#]/g)]
      .map((m) => m[1])
      .filter((target) => !files.has(target) && !files.has(`${target}index.html`))
      .map((target) => `${p.url}：リンク切れ /${target}`),
  );
  const urls = Map.groupBy(pages, (p) => p.url);
  const repeated = [...urls].filter(([, list]) => list.length > 1).map(([url]) => `URL ${url} が重複している`);
  const tooMany = files.size > LIMIT.cloudflareFreeFiles ? [`ファイル数 ${files.size} が、Cloudflare の無料枠を超えた`] : [];
  return [...broken, ...repeated, ...tooMany];
};

const errors: string[] = [];
const site = loadSite(errors);
const pages = buildPages(site);
const css = styles(site);
const js = script();
const files = new Map<string, string | Buffer>([
  ...pages.map((p): File => [filePath(p), document(p, site.info, css[0], js[0])]),
  css,
  js,
  ['_headers', headers([css[0], js[0]])],
  ...staticFiles(),
  ...icons(site),
  ...searchIndex(site),
  ...feeds(site, pages),
]);
errors.push(...findErrors(pages, files));

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
fs.rmSync(PATHS.out, { recursive: true, force: true });
for (const [name, body] of files) {
  const target = path.join(PATHS.out, name);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, body);
}
if (!site.info.url) console.warn('site.json の url が空のため、RSS・sitemap・OGP を省いた');
console.log(`号 ${site.issues.length}、記事 ${site.items.length}、技術 ${site.topics.length}、ファイル ${files.size}`);
