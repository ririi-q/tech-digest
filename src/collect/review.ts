import type { Site, Topic } from '../lib/types.ts';
import { REVIEW } from './rules.ts';

type Suggestion = { topic: string; from: Topic['depth']; to: Topic['depth'] };

export const suggestDepth = ({ topics, timeline, months, issues }: Pick<Site, 'topics' | 'timeline' | 'months' | 'issues'>) => {
  const first = Math.min(...issues.filter((i) => i.kind === 'day').map((i) => i.year * 12 + Number(i.id.slice(5, 7)) - 1));
  const canDemote = first <= months[12 - REVIEW.demoteMonths];
  return topics.flatMap((t): Suggestion[] => {
    const articles = (span: number) => (timeline.get(t.id) || []).filter((e) => e.item && e.at >= months[12 - span]).length;
    if (t.depth === 'wide' && articles(REVIEW.promoteMonths) >= REVIEW.promoteItems) return [{ topic: t.id, from: t.depth, to: 'watch' }];
    if (canDemote && t.depth === 'watch' && !articles(REVIEW.demoteMonths)) return [{ topic: t.id, from: t.depth, to: 'wide' }];
    return [];
  });
};
