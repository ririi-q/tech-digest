type Hit = { u: string; t: string; n: string; s?: string; i: string };

const MAX_HITS = 30;
const MONTHS_PER_LOAD = 3;
const DONE_KEY = 'td-done';

const find = <T extends Element>(selector: string) => document.querySelector<T>(selector) as T;
const create = (tag: string, className: string, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const normalize = (s: string) => s.normalize('NFKC').toLowerCase();

const input = find<HTMLInputElement>('.find');
const status = find<HTMLElement>('#hits p');
const results = find<HTMLElement>('#hits div');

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
  const link = Object.assign(create('a', 'row'), { href: hit.u });
  const icon = document.createElement('template');
  icon.innerHTML = hit.i;
  const label = create('span', '');
  label.append(create('span', 't', hit.t), create('small', '', hit.n));
  link.append(icon.content, label);
  return link;
};

let latest = 0;
const search = async () => {
  const run = ++latest;
  const words = normalize(input.value).split(/\s+/).filter(Boolean);
  document.body.toggleAttribute('data-q', words.length > 0);
  if (!words.length) return;
  const matches = (x: Hit) => {
    const text = normalize(`${x.t} ${x.n} ${x.s || ''}`);
    return words.every((w) => text.includes(w));
  };
  const [topics, months] = await loadFirst();
  const hits = topics.filter(matches);
  for (let i = 0; i < months.length && hits.length < MAX_HITS; i += MONTHS_PER_LOAD) {
    const loaded = await Promise.all(months.slice(i, i + MONTHS_PER_LOAD).map((m) => load<Hit>(m)));
    hits.push(...loaded.flat().filter(matches));
  }
  if (run !== latest) return;
  const shown = hits.slice(0, MAX_HITS);
  status.textContent = shown.length ? `${shown.length} 件${hits.length > MAX_HITS ? '以上' : ''}` : '該当なし';
  results.replaceChildren(...shown.map(row));
};

input.addEventListener('focus', () => void loadFirst());
input.addEventListener('input', () => void search());
input.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  const first = results.querySelector('a');
  if (e.key === 'Enter') first?.click();
  if (e.key === 'ArrowDown') first?.focus();
  if (e.key === 'Escape') {
    input.value = '';
    void search();
  }
});
addEventListener('keydown', (e) => {
  if (e.key !== 'k' || !(e.metaKey || e.ctrlKey)) return;
  e.preventDefault();
  input.focus();
});

const done = new Set<string>(JSON.parse(localStorage.getItem(DONE_KEY) || '[]'));
for (const box of document.querySelectorAll<HTMLInputElement>('[data-t]')) {
  const id = box.dataset.t || '';
  box.checked = done.has(id);
  box.addEventListener('change', () => {
    if (box.checked) done.add(id);
    else done.delete(id);
    localStorage.setItem(DONE_KEY, JSON.stringify([...done]));
  });
}

for (const code of document.querySelectorAll<HTMLElement>('.code')) {
  const button = create('button', '', 'コピー');
  button.addEventListener('click', async () => {
    await navigator.clipboard.writeText(code.querySelector('pre')?.textContent || '');
    button.textContent = 'コピー済み';
  });
  code.append(button);
}

const oldAddress = location.pathname === '/' && location.hash.match(/^#(\d{4}(?:-\d\d){0,2})\b/);
if (oldAddress) location.replace(`/${oldAddress[1]}/`);

if (!HTMLScriptElement.supports?.('speculationrules')) {
  const known = new Set<string>();
  addEventListener('pointerover', (e) => {
    const link = (e.target as Element).closest('a');
    if (!link || link.origin !== location.origin || known.has(link.href)) return;
    known.add(link.href);
    document.head.append(Object.assign(document.createElement('link'), { rel: 'prefetch', href: link.href }));
  });
}
