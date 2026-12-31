import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import type { AxeResults } from 'axe-core';
import axe from 'axe-core';
import { type Browser, type BrowserContextOptions, chromium } from 'playwright-core';
import { serve } from '../src/serve.ts';
import { build } from './build.ts';

const WIDTHS = [320, 390, 720, 1280, 1920];
const THEMES = ['light', 'dark'] as const;
const PAGES = ['/', '/t/', '/t/cloudflare/', '/todo/', '/about/', '/archive/', '/404.html', '/2026-12/', '/2026/', '/2026-12-31/try-grpc/'];
const KB = 1024;

const { out } = build();
const articles = fs
  .readdirSync(out, { recursive: true, encoding: 'utf8' })
  .filter((f) => /^\d{4}.*index\.html$/.test(f))
  .map((f) => `/${path.dirname(f)}/`);
let browser: Browser;
let site: Awaited<ReturnType<typeof serve>>;

before(async () => {
  site = await serve(out);
  browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
});
after(async () => {
  await browser.close();
  site.close();
});

const open = async (options: BrowserContextOptions = {}) => {
  const context = await browser.newContext({ baseURL: site.url, reducedMotion: 'reduce', viewport: { width: 1280, height: 850 }, ...options });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('404') && problems.push(m.text()));
  return { page, problems };
};

for (const colorScheme of THEMES) {
  test(`${colorScheme}：すべてのページが横にはみ出さない`, async () => {
    const { page, problems } = await open({ colorScheme });
    const wide: string[] = [];
    for (const url of new Set([...PAGES, ...articles])) {
      await page.goto(url);
      for (const view of url === '/t/' ? ['wall', 'board'] : ['']) {
        if (view) await page.locator(`label:has(#v-${view})`).click();
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 850 });
          const excess = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (excess > 0) wide.push(`${url} ${view} ${width}px：${excess}px`);
        }
      }
    }
    assert.deepEqual(wide, []);
    assert.deepEqual([...new Set(problems)], []);
  });

  for (const width of [390, 1280]) {
    test(`${colorScheme} ${width}px：axe の違反がない`, async () => {
      const { page } = await open({ colorScheme, viewport: { width, height: 850 }, bypassCSP: true });
      const found: string[] = [];
      for (const url of PAGES) {
        await page.goto(url);
        if (url === '/t/') await page.locator('label:has(#v-board)').click();
        if (url === '/todo/') await page.locator('[data-t]').first().check();
        await page.evaluate(axe.source);
        const { violations } = await page.evaluate<AxeResults>('axe.run()');
        found.push(...violations.map((v) => `${url} ${v.id}：${v.nodes[0].html.slice(0, 160)} ${v.nodes[0].failureSummary} (${v.nodes.length})`));
      }
      assert.deepEqual(found, []);
    });
  }
}

test('キーボードだけで、本文への移動・検索・分野の選択ができる', async () => {
  const { page } = await open();
  await page.goto('/');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'main');
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('typescript');
  await page.waitForSelector('#hits .row');
  assert.match((await page.locator('[role=status]').textContent()) || '', /^\d+ 件$/);
  await page.keyboard.press('Enter');
  await page.waitForURL('**/t/typescript/');
  await page.goto('/t/');
  await page.locator('#f-all').focus();
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#f-ai').isChecked(), true);
});

test('対応済みの印を保存する', async () => {
  const { page } = await open();
  await page.goto('/todo/');
  await page.locator('[data-t]').first().check();
  await page.reload();
  assert.equal(await page.locator('[data-t]').first().isChecked(), true);
});

test('前の URL から移動する', async () => {
  const { page } = await open();
  for (const [hash, url] of Object.entries({
    '2026-12-31': '2026-12-31',
    '2026-12-31-lang': '2026-12-31',
    '2026-12-summary': '2026-12',
    '2026-summary': '2026',
  })) {
    await page.goto('about:blank');
    await page.goto(`/#${hash}`);
    await page.waitForURL(`**/${url}/`);
  }
});

test('JavaScript なしで、全文と分野の絞り込みを使える', async () => {
  const { page } = await open({ javaScriptEnabled: false });
  await page.goto('/2026-12-31/marlin/');
  assert.match(await page.locator('main').innerText(), /99\.6%/);
  await page.goto('/t/');
  const all = await page.locator('.wall > a:visible').count();
  await page.locator('label:has(#f-lang)').click();
  const some = await page.locator('.wall > a:visible').count();
  assert.ok(some > 0 && some < all);
});

test('転送量が、ページ 30KB、JavaScript 5KB に収まる', async () => {
  for (const url of ['/', '/t/', '/2026/', '/2026-12-31/marlin/']) {
    const { page } = await open();
    const sizes: { type: string; size: number }[] = [];
    page.on('requestfinished', async (r) => sizes.push({ type: r.resourceType(), size: (await r.sizes()).responseBodySize }));
    await page.goto(url, { waitUntil: 'networkidle' });
    const total = (type?: string) => sizes.filter((s) => (type ? s.type === type : s.type !== 'image')).reduce((n, s) => n + s.size, 0);
    assert.ok(total() > 0 && total() <= 30 * KB, `${url} ${total()}`);
    assert.ok(total('script') > 0 && total('script') <= 5 * KB, `${url} ${total('script')}`);
  }
});
