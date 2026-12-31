type Hit = { u: string; t: string; n: string; s?: string; i: string };

const MAX_HITS = 30;
const MONTHS_PER_LOAD = 3;
const LAST = 'dram-last';

const find = <T extends Element>(selector: string) => document.querySelector<T>(selector) as T;
const create = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const normalize = (s: string) => s.normalize('NFKC').toLowerCase();

const dialog = find<HTMLDialogElement>('dialog');
const input = find<HTMLInputElement>('dialog input');
const status = find<HTMLElement>('dialog p');
const results = find<HTMLElement>('.hits');

const cache = new Map<string, Promise<unknown[]>>();
const load = <T>(name: string) => {
  const known = cache.get(name);
  if (known) return known as Promise<T[]>;
  const loading = fetch(`/x/${name}.json`).then((r) => r.json());
  loading.catch(() => cache.delete(name));
  cache.set(name, loading);
  return loading as Promise<T[]>;
};
const loadFirst = () => Promise.all([load<Hit>('t'), load<string>('months')]);

const row = (hit: Hit) => {
  const link = Object.assign(create('a', ''), { href: hit.u });
  const icon = document.createElement('template');
  icon.innerHTML = hit.i;
  const label = create('span', '', hit.t);
  label.append(create('small', '', hit.n));
  link.append(icon.content, label);
  return link;
};

let latest = 0;
const search = async () => {
  const run = ++latest;
  const words = normalize(input.value).split(/\s+/).filter(Boolean);
  const matches = (x: Hit) => {
    const text = normalize(`${x.t} ${x.n} ${x.s || ''}`);
    return words.length > 0 && words.every((w) => text.includes(w));
  };
  const [tags, months] = await loadFirst();
  const hits = tags.filter(matches);
  for (let i = 0; words.length && i < months.length && hits.length < MAX_HITS; i += MONTHS_PER_LOAD) {
    const loaded = await Promise.all(months.slice(i, i + MONTHS_PER_LOAD).map((m) => load<Hit>(m)));
    hits.push(...loaded.flat().filter(matches));
  }
  if (run !== latest) return;
  const shown = hits.slice(0, MAX_HITS);
  const count = shown.length ? `${shown.length} 件${hits.length > MAX_HITS ? '以上' : ''}` : '該当なし';
  status.textContent = words.length ? count : '';
  results.replaceChildren(...shown.map(row));
};

const open = () => {
  if (!dialog.open) dialog.showModal();
  input.select();
  void loadFirst();
};
for (const button of document.querySelectorAll('.find')) button.addEventListener('click', open);
addEventListener('keydown', (e) => {
  const rel = { ArrowLeft: 'prev', ArrowRight: 'next' }[e.key];
  const busy = dialog.open || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || (e.target as Element).closest('input, .tw, .code, .flow');
  if (rel && !busy) document.querySelector<HTMLAnchorElement>(`.steps [rel=${rel}]`)?.click();
  if (e.key !== 'k' || !(e.metaKey || e.ctrlKey)) return;
  e.preventDefault();
  open();
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close();
});
input.addEventListener('input', () => void search());
dialog.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  const links = [...results.querySelectorAll('a')];
  const at = links.indexOf(document.activeElement as HTMLAnchorElement);
  if (e.key === 'Enter' && at < 0) links[0]?.click();
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  (links[at + step] || (step < 0 ? input : links[at]))?.focus();
});

const newest = document.body.dataset.latest || '';
const last = sessionStorage[LAST] ?? localStorage[LAST] ?? newest;
sessionStorage[LAST] = last;
localStorage[LAST] = newest;
for (const day of document.querySelectorAll<HTMLElement>('[data-day]')) {
  if ((day.dataset.day || '') > last) day.insertAdjacentHTML('beforeend', '<span class="new">新着</span>');
}

document.querySelector('.views')?.addEventListener('change', (e) => {
  localStorage['dram-view'] = (e.target as HTMLInputElement).value;
});

for (const code of document.querySelectorAll<HTMLElement>('.code')) {
  const button = create('button', '', 'コピー');
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(code.querySelector('pre')?.textContent || '');
    button.textContent = 'コピー済み';
  });
  code.append(button);
}

if (!HTMLScriptElement.supports?.('speculationrules')) {
  const known = new Set<string>();
  addEventListener('pointerover', (e) => {
    const link = (e.target as Element).closest('a');
    if (!link || link.origin !== location.origin || known.has(link.href)) return;
    known.add(link.href);
    document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: link.href }));
  });
}
for (const link of document.querySelectorAll('aside [aria-current], .pane [aria-current]')) link.scrollIntoView({ block: 'nearest' });
