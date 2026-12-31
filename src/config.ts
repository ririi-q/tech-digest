const root = new URL('../', import.meta.url).pathname;

export const PATHS = {
  root,
  content: process.env.CONTENT || `${root}content/`,
  icons: `${root}icons/`,
  assets: `${root}assets/`,
  out: process.env.OUT || `${root}dist/`,
};

export const LIMIT = {
  listItems: 45,
  historyPerTopic: 40,
  historyPerItem: 7,
  dotsPerMonth: 4,
  dotsPerBoard: 240,
  feedItems: 30,
  archiveCovers: 60,
  cloudflareFreeFiles: 20_000,
};
