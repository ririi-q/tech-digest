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
  recentDays: 30,
  recentItems: 300,
  related: 3,
  pane: 14,
  bodyCharacters: 450,
  repos: 15,
  weekDays: 7,
  monthDays: 30,
  feedItems: 30,
  cloudflareFreeFiles: 20_000,
};

export const RESTORE_VIEW = "document.querySelector('[name=view][value='+(localStorage['dram-view']||'list')+']')?.click()";
