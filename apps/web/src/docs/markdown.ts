export interface MarkdownRenderOptions {
  rewriteHref: (href: string) => string;
}

export function slugifyHeading(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export interface DocHeading {
  id: string;
  text: string;
  level: 2 | 3;
}

export function extractDocHeadings(source: string): DocHeading[] {
  const headings: DocHeading[] = [];
  let inFence = false;
  for (const line of source.replace(/\r\n/g, '\n').split('\n')) {
    if (line.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^(#{2,3})\s+(.+)$/.exec(line);
    if (!match) continue;
    const text = match[2].trim();
    headings.push({
      id: slugifyHeading(text),
      text,
      level: match[1].length as 2 | 3,
    });
  }
  return headings;
}

export function renderMarkdown(
  source: string,
  options: MarkdownRenderOptions,
): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];

    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (line.startsWith('```')) {
      const fence: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index].startsWith('```')) {
        fence.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      html.push(
        `<pre><code>${escapeHtml(fence.join('\n'))}</code></pre>`,
      );
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2].trim();
      const id = slugifyHeading(text);
      html.push(
        `<h${level} id="${escapeAttr(id)}">${renderInline(text, options)}</h${level}>`,
      );
      index += 1;
      continue;
    }

    if (/^---+$/.test(line.trim())) {
      html.push('<hr />');
      index += 1;
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^>\s?/.test(lines[index])) {
        quote.push(lines[index].replace(/^>\s?/, '').trim());
        index += 1;
      }
      html.push(
        `<blockquote>${quote
          .filter(Boolean)
          .map((item) => `<p>${renderInline(item, options)}</p>`)
          .join('')}</blockquote>`,
      );
      continue;
    }

    if (isTableStart(lines, index)) {
      const table = readTable(lines, index, options);
      html.push(table.html);
      index = table.next;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const list = readList(lines, index, 'ul', options);
      html.push(list.html);
      index = list.next;
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const list = readList(lines, index, 'ol', options);
      html.push(list.html);
      index = list.next;
      continue;
    }

    const paragraph: string[] = [line.trim()];
    index += 1;
    while (
      index < lines.length &&
      lines[index].trim() &&
      !isBlockStart(lines, index)
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    html.push(`<p>${renderInline(paragraph.join(' '), options)}</p>`);
  }

  return html.join('\n');
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index];
  return (
    line.startsWith('```') ||
    /^(#{1,3})\s+/.test(line) ||
    /^---+$/.test(line.trim()) ||
    /^>\s?/.test(line) ||
    /^\s*[-*]\s+/.test(line) ||
    /^\s*\d+\.\s+/.test(line) ||
    isTableStart(lines, index)
  );
}

function isTableStart(lines: string[], index: number): boolean {
  const header = lines[index];
  const divider = lines[index + 1];
  return Boolean(
    header?.includes('|') &&
      divider &&
      /^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(divider),
  );
}

function readTable(
  lines: string[],
  start: number,
  options: MarkdownRenderOptions,
): { html: string; next: number } {
  const rows: string[][] = [];
  let index = start;
  while (index < lines.length && lines[index].includes('|')) {
    if (!/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(lines[index])) {
      rows.push(splitTableRow(lines[index]));
    }
    index += 1;
  }
  const [head, ...body] = rows;
  const thead = head
    ? `<thead><tr>${head.map((cell) => `<th>${renderInline(cell, options)}</th>`).join('')}</tr></thead>`
    : '';
  const tbody = `<tbody>${body
    .map(
      (row) =>
        `<tr>${row.map((cell) => `<td>${renderInline(cell, options)}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody>`;
  return { html: `<table>${thead}${tbody}</table>`, next: index };
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function readList(
  lines: string[],
  start: number,
  kind: 'ul' | 'ol',
  options: MarkdownRenderOptions,
): { html: string; next: number } {
  const items: string[] = [];
  let index = start;
  const pattern = kind === 'ul' ? /^\s*[-*]\s+(.+)$/ : /^\s*\d+\.\s+(.+)$/;
  while (index < lines.length) {
    const match = pattern.exec(lines[index]);
    if (!match) break;
    items.push(`<li>${renderInline(match[1], options)}</li>`);
    index += 1;
  }
  return { html: `<${kind}>${items.join('')}</${kind}>`, next: index };
}

function renderInline(text: string, options: MarkdownRenderOptions): string {
  const tokens: string[] = [];
  const stash = (html: string) => {
    const key = `\u0000${tokens.length}\u0000`;
    tokens.push(html);
    return key;
  };

  let output = escapeHtml(text);
  output = output.replace(/`([^`]+)`/g, (_match, code: string) =>
    stash(`<code>${code}</code>`),
  );
  output = output.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_match, label: string, href: string) => {
      const safeHref = options.rewriteHref(unescapeHtml(href));
      return stash(
        `<a href="${escapeAttr(safeHref)}">${label}</a>`,
      );
    },
  );
  output = output.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  output = output.replace(/\u0000(\d+)\u0000/g, (_match, id: string) => tokens[Number(id)] ?? '');
  return output;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeAttr(value: string): string {
  return escapeHtml(value).replace(/'/g, '&#39;');
}

function unescapeHtml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}
