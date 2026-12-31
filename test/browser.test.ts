import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import type { AxeResults } from 'axe-core';
import axe from 'axe-core';
import { type Browser, type BrowserContextOptions, chromium } from 'playwright-core';
import { serve } from '../src/serve.ts';
import { articlesIn, build, pagesIn } from './build.ts';

const WIDTHS = [320, 390, 720, 1280, 1920];
const THEMES = ['light', 'dark'] as const;
const KB = 1024;

const { out } = build();
const pages = pagesIn(out);
const [article] = articlesIn(out);
const days = pages.filter((url) => /^\/\d{4}-\d\d-\d\d\/$/.test(url));
const samples = ['/', '/repos/', '/t/', '/t/action/', '/t/security/', '/about/', '/404.html', days[0], article];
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
    for (const url of [...pages, '/404.html']) {
      await page.goto(url);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 850 });
        const excess = await page.evaluate(() =>
          Math.max(...[...document.querySelectorAll('html, .tw, .flow, .bars')].map((e) => e.scrollWidth - e.clientWidth)),
        );
        if (excess > 0) wide.push(`${url} ${width}px：${excess}px`);
      }
    }
    assert.deepEqual(wide, []);
    assert.deepEqual([...new Set(problems)], []);
  });

  for (const width of [390, 1280]) {
    test(`${colorScheme} ${width}px：axe の違反がない`, async () => {
      const { page } = await open({ colorScheme, viewport: { width, height: 850 }, bypassCSP: true });
      const found: string[] = [];
      for (const url of samples) {
        await page.goto(url);
        if (url === '/about/') await page.keyboard.press('ControlOrMeta+k');
        await page.evaluate(axe.source);
        const { violations } = await page.evaluate<AxeResults>('axe.run()');
        found.push(...violations.map((v) => `${url} ${v.id}：${v.nodes[0].html.slice(0, 160)} ${v.nodes[0].failureSummary} (${v.nodes.length})`));
      }
      assert.deepEqual(found, []);
    });
  }
}

test('キーボードだけで、本文への移動と検索ができる', async () => {
  const { page } = await open();
  await page.goto('/');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement?.id), 'main');
  await page.keyboard.press('ControlOrMeta+k');
  await page.keyboard.type('セキュリティ');
  await page.waitForSelector('.hits a');
  assert.match((await page.locator('[role=status]').textContent()) || '', /^\d+ 件/);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('href')), '/t/security/');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/t/security/');
});

for (const viewport of [
  { width: 390, height: 844 },
  { width: 1360, height: 900 },
]) {
  test(`${viewport.width}px：キーボードで選んだ項目が、固定の表示に隠れない`, async () => {
    const { page } = await open({ viewport });
    await page.goto('/');
    await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.col a')].at(-1)?.focus());
    const hidden: string[] = [];
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Shift+Tab');
      const covered = await page.evaluate(() => {
        const link = document.activeElement as HTMLElement;
        const { x, y, width, height } = link.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);
        return top?.closest('.tool, .bar, h2') === link.closest('.tool, .bar, h2') ? '' : link.textContent;
      });
      if (covered) hidden.push(covered);
    }
    assert.deepEqual(hidden, []);
  });
}

test('左右の矢印キーで、前後の記事へ移動する', async () => {
  const { page } = await open({ viewport: { width: 1360, height: 850 } });
  await page.goto('/');
  const first = (await page.locator('article h3 a').first().getAttribute('href')) || '';
  await page.goto(first);
  const next = await page.locator('.steps [rel=next]').getAttribute('href');
  await page.keyboard.press('ArrowRight');
  await page.waitForURL(`**${next}`);
  assert.equal(await page.locator('.pane [aria-current]').getAttribute('href'), next);
  await page.keyboard.press('ArrowLeft');
  await page.waitForURL(`**${first}`);
});

test('前回より後の日付に、新着の印を付ける', async () => {
  const { page } = await open();
  await page.goto('/');
  assert.equal(await page.locator('.new').count(), 0);
  await page.evaluate((day) => {
    localStorage.setItem('dram-last', day);
    sessionStorage.clear();
  }, days.toSorted().at(-2)?.slice(1, -1) || '');
  await page.reload();
  assert.equal(await page.locator('.new').count(), 1);
  await page.reload();
  assert.equal(await page.locator('.new').count(), 1);
});

test('表示の切り替えが、ほかのタグでも続く', async () => {
  for (const view of ['grid', 'time']) {
    const { page } = await open({ viewport: { width: 320, height: 700 }, bypassCSP: true });
    await page.goto('/');
    await page.locator(`[name=view][value=${view}]`).check();
    await page.goto('/t/security/');
    assert.equal(await page.locator('[name=view]:checked').inputValue(), view);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), view);
    await page.evaluate(axe.source);
    const { violations } = await page.evaluate<AxeResults>('axe.run()');
    assert.deepEqual(
      violations.map((v) => `${view} ${v.id}：${v.nodes[0].html.slice(0, 160)}`),
      [],
    );
  }
});

test('JavaScript なしで、全文とタグの一覧を使える', async () => {
  const { page } = await open({ javaScriptEnabled: false });
  await page.goto(article);
  assert.match(await page.locator('main').innerText(), /出典/);
  await page.locator('.side a[href="/t/security/"]').click();
  assert.ok((await page.locator('article').count()) > 0);
});

test('転送量が、ページ 30KB、JavaScript 5KB に収まる', async () => {
  for (const url of ['/', '/t/', days[0], article]) {
    const { page } = await open();
    const sizes: { type: string; size: number }[] = [];
    page.on('requestfinished', async (r) => sizes.push({ type: r.resourceType(), size: (await r.sizes()).responseBodySize }));
    await page.goto(url, { waitUntil: 'networkidle' });
    const total = (type?: string) => sizes.filter((s) => (type ? s.type === type : s.type !== 'image')).reduce((n, s) => n + s.size, 0);
    assert.ok(total() > 0 && total() <= 30 * KB, `${url} ${total()}`);
    assert.ok(total('script') > 0 && total('script') <= 5 * KB, `${url} ${total('script')}`);
  }
});
