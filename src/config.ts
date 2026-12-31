const root = new URL('../', import.meta.url).pathname;

export const PATHS = {
  root,
  content: process.env.CONTENT || `${root}content/`,
  icons: `${root}icons/`,
  assets: `${root}assets/`,
  out: process.env.OUT || `${root}dist/`,
};

export const LIMIT = {
  pageItems: 40,
  sideTags: 10,
  recentDays: 30,
  recentItems: 300,
  related: 3,
  feedItems: 30,
  cloudflareFreeFiles: 20_000,
};
