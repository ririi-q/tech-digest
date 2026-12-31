import type { Topic } from '../lib/types.ts';

export type Kind = 'security' | 'eol' | 'major' | 'release' | 'news' | 'patch' | 'pre';

export const SCORE = {
  tier: [0, 3, 1, 0],
  depth: { core: 3, watch: 1, wide: 0 } satisfies Record<Topic['depth'], number>,
  kind: { security: 5, eol: 4, major: 4, release: 2, news: 2, patch: -3, pre: -4 } satisfies Record<Kind, number>,
  otherSource: 2,
  otherSourcesMax: 4,
  points: [
    { points: 500, score: 3 },
    { points: 150, score: 2 },
  ],
  voice: 2,
};

export const MAX = {
  total: 32,
  perCategory: 12,
  perSource: 6,
  perVoice: 2,
  perTopic: { core: 4, watch: 3, wide: 2 } satisfies Record<Topic['depth'], number>,
  talk: 12,
};

export const STANDS_ALONE: Kind[] = ['security', 'eol', 'major'];

export const MIN = { score: 5, talkPoints: 300, hatena: 10, hn: 30, forksPerStar: 0.02 };

export const NUMBERS = { days: 10, hatenaUrls: 40, repos: 40, reposPerSearch: 5 };

export const REVIEW = { promoteItems: 3, promoteMonths: 3, demoteMonths: 6, failedDays: 3 };

export const FETCH = { agent: 'tech-digest-collector', gapMs: 3000, timeoutMs: 20_000 };
