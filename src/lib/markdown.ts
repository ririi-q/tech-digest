import type { RawItem } from './types.ts';

const ESCAPE: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPE[c]);

export const inline = (s: string) =>
  s
    .split(/(`[^`]+`)/)
    .map((part) =>
      part.length > 2 && part[0] === '`'
        ? `<code>${esc(part.slice(1, -1))}</code>`
        : esc(part)
            .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
            .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
            .replace(/\[([^\]]+)\]\((\/[\w/-]+)\)/g, '<a href="$2">$1</a>'),
    )
    .join('');

export const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`|\*\*/g, '');

const cells = (line: string) =>
  line
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((x) => x.trim());
const number = (s: string) => Number.parseFloat(s.replace(/[^\d.]/g, '')) || 0;

const bars = (lines: string[]) => {
  const [head, ...rows] = lines.map(cells);
  const max = Math.max(...rows.flatMap((r) => r.slice(1).map(number)));
  const html = rows.map(([name, ...values]) => {
    const top = head[0] === 'each' ? Math.max(...values.map(number)) : max;
    const bar = (v: string) => {
      const percent = values.length === 1 && v.endsWith('%');
      const width = percent ? v.slice(0, -1) : ((number(v) / top) * 100).toFixed(1);
      return `<i><u style="width:${width}%"></u></i><span>${inline(v)}</span>`;
    };
    if (values.length === 1) return `<div class="one"><b>${inline(name)}</b>${bar(values[0])}</div>`;
    return `<div><b>${inline(name)}</b>${values.map((v, i) => `<p><span>${inline(head[i + 1])}</span>${bar(v)}</p>`).join('')}</div>`;
  });
  const caption = rows[0].length > 2 ? '' : `<figcaption>${inline(head.at(-1) ?? '')}</figcaption>`;
  return `<figure class="bars">${caption}${html.join('')}</figure>`;
};

const flow = (lines: string[]) => {
  const rows = lines.map((line) =>
    line.startsWith('->')
      ? `<li class="way">${inline(line.slice(2).trim())}</li>`
      : `<li>${cells(line)
          .map((x) => `<span>${inline(x)}</span>`)
          .join('')}</li>`,
  );
  return `<ol class="flow">${rows.join('')}</ol>`;
};

export const HEADING = '#### ';

const FENCES: Record<string, (lines: string[]) => string> = { bars, flow };

const table = (rows: string[][]) => {
  const [head, , ...body] = rows;
  const th = head.map((x) => `<th scope="col">${inline(x)}</th>`).join('');
  const tr = body.map((r) => `<tr>${r.map((c, i) => `<td data-l="${esc(head[i])}">${inline(c)}</td>`).join('')}</tr>`);
  return `<div class="tw"><table${head.length > 2 ? ' class="wide"' : ''}><thead><tr>${th}</tr></thead><tbody>${tr.join('')}</tbody></table></div>`;
};

type Block = { pattern: RegExp; render: (lines: string[]) => string };

const list = (tag: 'ul' | 'ol', marker: RegExp): Block => ({
  pattern: marker,
  render: (lines) => `<${tag}>${lines.map((l) => `<li>${inline(l.replace(marker, ''))}</li>`).join('')}</${tag}>`,
});

const GROUPS: Block[] = [{ pattern: /^\|/, render: (lines) => table(lines.map(cells)) }, list('ul', /^- /), list('ol', /^\d+\. /)];

const fence = (kind: string, lines: string[]) =>
  FENCES[kind]?.(lines.filter((l) => l.trim())) ?? `<div class="code"><pre tabindex="0"><code>${esc(lines.join('\n'))}</code></pre></div>`;

const untilFalse = (lines: string[], test: (line: string) => boolean) => {
  const end = lines.findIndex((l) => !test(l));
  return end < 0 ? lines : lines.slice(0, end);
};

export const blocks = (lines: string[]) => {
  let html = '';
  let rest = lines;
  while (rest.length) {
    const [line] = rest;
    const group = GROUPS.find((g) => g.pattern.test(line));
    if (line.startsWith('```')) {
      const inner = untilFalse(rest.slice(1), (l) => !l.startsWith('```'));
      html += fence(line.slice(3).trim(), inner);
      rest = rest.slice(inner.length + 2);
    } else if (group) {
      const inner = untilFalse(rest, (l) => group.pattern.test(l));
      html += group.render(inner);
      rest = rest.slice(inner.length);
    } else {
      if (line.startsWith(HEADING)) html += `<h2>${inline(line.slice(HEADING.length))}</h2>`;
      else if (line.trim()) html += `<p>${inline(line)}</p>`;
      rest = rest.slice(1);
    }
  }
  return html;
};

export const parse = (md: string) => {
  const items: RawItem[] = [];
  for (const line of md.replace(/\r/g, '').split('\n')) {
    if (line.startsWith('### ')) {
      const [title, tags = '', slug = ''] = cells(line.slice(4));
      items.push({ title, tags: tags.split(/\s+/).filter(Boolean), slug, body: [] });
    } else items.at(-1)?.body.push(line);
  }
  return items;
};
