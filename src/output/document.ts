import { createHash } from 'node:crypto';
import { RESTORE_VIEW } from '../config.ts';
import { esc } from '../lib/markdown.ts';
import type { Page, SiteInfo } from '../lib/types.ts';
import { html } from '../view/html.ts';

const PRERENDER = '{"prerender":[{"where":{"href_matches":"/*"},"eagerness":"moderate"}]}';

const card = (p: Page, { name, url, description }: SiteInfo) => html`
  <link rel="canonical" href="${url}${p.url}">
  <link rel="alternate" type="application/rss+xml" title="${name}" href="/feed.xml">
  <meta property="og:type" content="${p.kind === 'item' ? 'article' : 'website'}">
  <meta property="og:site_name" content="${name}">
  <meta property="og:title" content="${esc(p.title)}">
  <meta property="og:description" content="${esc(p.description || description)}">
  <meta property="og:url" content="${url}${p.url}">
  <meta property="og:image" content="${url}/og.png">
  <meta name="twitter:card" content="summary_large_image">`;

export const document = (p: Page, info: SiteInfo, css: string, js: string, latest: string) => html`
  <!DOCTYPE html>
  <html lang="ja">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
    <title>${esc(p.title)}${p.kind !== 'home' && `｜${info.name}`}</title>
    <meta name="description" content="${esc(p.description || info.description)}">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    ${info.url && p.kind !== 'missing' && card(p, info)}
    <link rel="stylesheet" href="/${css}">
    <script src="/${js}" defer></script>
    <script type="speculationrules">${PRERENDER}</script>
  </head>
  <body class="${p.kind}" data-latest="${latest}"${p.color && ` style="--c:${p.color}"`}>${p.html}</body>
  </html>`;

const allowInline = (code: string) => `'sha256-${createHash('sha256').update(code).digest('base64')}'`;

const policy = () => {
  return [
    "default-src 'none'",
    `script-src 'self' ${allowInline(PRERENDER)} ${allowInline(RESTORE_VIEW)}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "connect-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
};

export const headers = (immutable: string[]) =>
  [
    '/*',
    `  Content-Security-Policy: ${policy()}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    ...immutable.flatMap((path) => [`/${path}`, '  Cache-Control: public, max-age=31556952, immutable']),
    '/llms.txt',
    '  Content-Type: text/plain; charset=utf-8',
    '/i/*',
    '  Cache-Control: public, max-age=604800',
    '',
  ].join('\n');
