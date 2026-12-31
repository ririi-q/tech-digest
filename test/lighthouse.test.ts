import assert from 'node:assert/strict';
import test from 'node:test';
import lighthouse from 'lighthouse';
import { chromium } from 'playwright-core';
import { serve } from '../src/serve.ts';
import { articlesIn, build } from './build.ts';

const PORT = 9333;
const MINIMUM = 0.95;

test('スマートフォンの Lighthouse がすべて 95 以上', async (t) => {
  const { out } = build();
  const site = await serve(out);
  const args = [`--remote-debugging-port=${PORT}`];
  const browser = await chromium.launch({ args, ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }) });
  try {
    for (const url of ['/', articlesIn(out)[0], '/t/']) {
      const result = await lighthouse(site.url + url, { port: PORT, onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] });
      for (const { title, score, auditRefs } of Object.values(result?.lhr.categories || {})) {
        const failed = auditRefs.filter((a) => a.weight && (result?.lhr.audits[a.id].score ?? 1) < 1).map((a) => a.id);
        t.diagnostic(`${url} ${title} ${Math.round((score || 0) * 100)} ${failed.join(' ')}`);
        assert.ok((score || 0) >= MINIMUM, `${url} ${title} ${score}：${failed}`);
      }
    }
  } finally {
    await browser.close();
    site.close();
  }
});
