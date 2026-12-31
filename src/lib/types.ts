export type Category = { id: string; name: string; in: string; out: string; ask: string[] };

export type Topic = {
  id: string;
  name: string;
  cat: string;
  depth: 'core' | 'watch' | 'wide';
  alias: string[];
  color: string;
  icon?: string;
  letter?: string;
  ink?: boolean;
  version?: string;
  from?: string;
  eol?: string;
  history?: [date: string, text: string][];
};

export type Taxonomy = { categories: Category[]; statuses: string[]; kinds: Record<string, string>; topics: Topic[] };

export type Source = {
  id: string;
  url: string;
  tier: number;
  cat: string;
  topic?: string;
  gate?: string;
  voice?: boolean;
  signal?: boolean;
  only?: string;
  route?: 'browser' | 'x' | 'none';
  max?: number;
};

export type State = Record<string, { version: string; date: string; due: { date: string; cycle: string }[] }>;

export type RawItem = { title: string; date: string; status: string; topics: string[]; slug: string; body: string[] };
export type RawSection = { name: string; body: string[]; items: RawItem[] };

export type Item = {
  url: string;
  title: string;
  date: string;
  status: string;
  topics: Topic[];
  unverified: string;
  html: string;
  sources: string;
  summary: string;
  issue: Issue;
  isVoice: boolean;
  at: number;
};
export type Section = { name: string; body: string[]; items: Item[] };
export type Cover = { url: string; title: string; topic: Topic };
export type Issue = {
  url: string;
  id: string;
  kind: 'day' | 'month' | 'year';
  label: string;
  short: string;
  title: string;
  lead: string;
  cover?: Cover;
  year: number;
  sections: Section[];
  items: Item[];
};

export type Event = { at: number; date: string; text: string; item?: Item };
export type Deadline = { at: number; date: string; topic: string; text: string };
export type Urgent = { topic: string; name: string; to: string };

export type SiteInfo = { name: string; tagline: string; description: string; url: string; repository: string };

export type Site = {
  info: SiteInfo;
  categories: Category[];
  topics: Topic[];
  sources: Source[];
  issues: Issue[];
  items: Item[];
  current: Issue;
  year: number;
  months: number[];
  timeline: Map<string, Event[]>;
  urgent: Urgent[];
  deadlines: Deadline[];
};
export type Page = { url: string; title: string; kind: string; html: string; color?: string; description?: string; date?: string };
