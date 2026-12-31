import type { RawItem, RawSection } from './types.ts';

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
            .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+|#[\w-]+)\)/g, '<a href="$2">$1</a>'),
    )
    .join('');

export const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/`|\*\*/g, '');

const cells = (line: string) =>
  line
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((x) => x.trim());
const number = (s: string) => Number.parseFloat(s.replace(/[^\d.]/g, '')) || 0;

const todo = (lines: string[]) => {
  const rows = lines.map((line) => {
    const [name, reason, action] = cells(line);
    return `<li><label><input type="checkbox" data-t="${esc(name + action)}"><span><b>${inline(name)}</b><span>${inline(reason)}</span><strong>${inline(action)}</strong></span></label></li>`;
  });
  return `<ul class="todo">${rows.join('')}</ul>`;
};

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
  return `<div class="bars">${html.join('')}</div>`;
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

const FENCES: Record<string, (lines: string[]) => string> = { todo, bars, flow };

const table = (rows: string[][]) => {
  const [head, , ...body] = rows;
  const th = head.map((x) => `<th scope="col">${inline(x)}</th>`).join('');
  const tr = body.map((r) => `<tr>${r.map((c, i) => `<td data-l="${esc(head[i])}">${inline(c)}</td>`).join('')}</tr>`);
  return `<div class="tw"><table class="c${head.length}"><thead><tr>${th}</tr></thead><tbody>${tr.join('')}</tbody></table></div>`;
};

type Block = { pattern: RegExp; render: (lines: string[]) => string };

const list = (tag: 'ul' | 'ol', marker: RegExp): Block => ({
  pattern: marker,
  render: (lines) => `<${tag}>${lines.map((l) => `<li>${inline(l.replace(marker, ''))}</li>`).join('')}</${tag}>`,
});

const GROUPS: Block[] = [{ pattern: /^\|/, render: (lines) => table(lines.map(cells)) }, list('ul', /^- /), list('ol', /^\d+\. /)];

const fence = (kind: string, lines: string[]) =>
  FENCES[kind]?.(lines.filter((l) => l.trim())) ?? `<div class="code"><pre tabindex="0"><code>${esc(lines.join('\n'))}</code></pre></div>`;

const paragraph = (line: string) => (line.startsWith('出典：') ? `<p class="srcp">${inline(line.slice(3))}</p>` : `<p>${inline(line)}</p>`);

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
      if (line.trim()) html += paragraph(line);
      rest = rest.slice(1);
    }
  }
  return html.replace(/href="#(\d{4}(?:-\d\d){0,2})[^"]*"/g, 'href="/$1/"');
};

const item = (line: string): RawItem => {
  const [title, date = '', status = '', topics = '', slug = ''] = line.split('|').map((x) => x.trim());
  return { title, date, status, topics: topics === '-' ? [] : topics.split(/\s+/).filter(Boolean), slug, body: [] };
};

export const parse = (md: string) => {
  const [head, ...rest] = md.replace(/\r/g, '').split('\n===\n');
  const meta: Record<string, string> = {};
  for (const line of head.split('\n')) {
    const at = line.indexOf(':');
    if (at > 0) meta[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  const sections: RawSection[] = [];
  let target: string[] | undefined;
  for (const line of rest.join('\n===\n').split('\n')) {
    const section = sections.at(-1);
    if (line.startsWith('## ')) {
      const next = { name: line.slice(3).trim(), body: [], items: [] };
      sections.push(next);
      target = next.body;
    } else if (line.startsWith('### ') && section) {
      const next = item(line.slice(4));
      section.items.push(next);
      target = next.body;
    } else target?.push(line);
  }
  return { meta, sections };
};
