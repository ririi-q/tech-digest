import type { Item, Topic } from '../lib/types.ts';
import { REVIEW } from './rules.ts';

type Suggestion = { topic: string; from: Topic['depth']; to: Topic['depth'] };

const monthsBefore = (date: string, months: number) => {
  const [y, m] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - months, 1)).toISOString().slice(0, 10);
};

export const suggestDepth = (topics: Topic[], byTag: Map<string, Pick<Item, 'date'>[]>, first: string, latest: string) => {
  const canDemote = first < monthsBefore(latest, REVIEW.demoteMonths - 1);
  return topics.flatMap((t): Suggestion[] => {
    const articles = (span: number) => (byTag.get(t.id) || []).filter((i) => i.date >= monthsBefore(latest, span)).length;
    if (t.depth === 'wide' && articles(REVIEW.promoteMonths) >= REVIEW.promoteItems) return [{ topic: t.id, from: t.depth, to: 'watch' }];
    if (canDemote && t.depth === 'watch' && !articles(REVIEW.demoteMonths)) return [{ topic: t.id, from: t.depth, to: 'wide' }];
    return [];
  });
};
