export type Category = { id: string; name: string; in: string; out: string; ask: string[]; color: string; icon: string };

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
  eol?: string;
  own?: boolean;
};

export type Taxonomy = { categories: Category[]; kinds: Record<string, string>; topics: Topic[] };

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

export type Reaction = { hatena?: number; hn?: number; thread?: string; stars?: number; date?: string };

export type Numbers = Record<string, Reaction>;

export type Repo = { name: string; stars: number; created: string; language: string };

export type Count = { name: string; short: string; value: number; url: string; date: string };

export type Repos = { date: string; repos: Repo[] };

export type Format = { name: string; sections: Record<string, string> };

export type RawItem = { title: string; tags: string[]; slug: string; body: string[] };

export type Tag = Pick<Topic, 'id' | 'name' | 'letter' | 'ink' | 'own'> & { color: string; icon?: string; main?: boolean };

export type Item = {
  url: string;
  title: string;
  date: string;
  tags: Tag[];
  face: Tag;
  action?: { target: string; todo: string };
  unverified: string;
  html: string;
  sources: string;
  summary: string;
  counts: Count[];
};

export type SiteInfo = { name: string; tagline: string; description: string; url: string; repository: string };

export type NotedRepo = Repo & { note: string };

export type Site = {
  info: SiteInfo;
  categories: Category[];
  topics: Topic[];
  sources: Source[];
  tags: Tag[];
  items: Item[];
  byTag: Map<string, Item[]>;
  latest: string;
  repos: { date: string; list: NotedRepo[] };
};
export type Page = { url: string; title: string; kind: string; html: string; color?: string; description?: string };
