import type { Site, Topic } from '../lib/types.ts';
import { REVIEW } from './rules.ts';

type Suggestion = { topic: string; from: Topic['depth']; to: Topic['depth'] };

export const suggestDepth = ({ topics, timeline, months }: Pick<Site, 'topics' | 'timeline' | 'months'>) =>
  topics.flatMap((t): Suggestion[] => {
    const articles = (span: number) => (timeline.get(t.id) || []).filter((e) => e.item && e.at >= months[12 - span]).length;
    if (t.depth === 'wide' && articles(REVIEW.promoteMonths) >= REVIEW.promoteItems) return [{ topic: t.id, from: t.depth, to: 'watch' }];
    if (t.depth === 'watch' && !articles(REVIEW.demoteMonths)) return [{ topic: t.id, from: t.depth, to: 'wide' }];
    return [];
  });
