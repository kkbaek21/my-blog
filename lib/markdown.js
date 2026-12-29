'use strict';

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`]*)$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}> ?/;
const LIST_ITEM = /^( *)([-*+]|\d{1,9}[.)])(?:( +)(.*))?$/;
const WORD = /[\p{L}\p{N}]/u;
const PUNCTUATION = /[!-/:-@[-`{-~]/;

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// http, https, mailto, 상대 경로, #앵커만 통과시킨다. 그 외에는 null.
function safeUrl(raw) {
  const url = raw.trim();
  if (/[\u0000-\u001f\u007f]/.test(url)) return null;
  if (/^[/\\]/.test(url)) return null;
  const scheme = /^([^/?#]*?):/.exec(url);
  if (scheme && !/^(https?|mailto)$/i.test(scheme[1])) return null;
  return url.replace(/ /g, '%20');
}

// 다른 글(.md)로 가는 상대 링크를 빌드된 .html 주소로 바꾼다.
function toPageUrl(url) {
  if (/^[a-z]+:/i.test(url)) return url;
  return url.replace(/\.md(?=$|[?#])/i, '.html');
}

/* ---------- 인라인 ---------- */

function matchCodeSpan(text, start) {
  const ticks = /^`+/.exec(text.slice(start))[0];
  let from = start + ticks.length;
  while (from < text.length) {
    const open = text.indexOf('`', from);
    if (open === -1) return null;
    let end = open;
    while (text[end] === '`') end += 1;
    if (end - open === ticks.length) {
      let code = text.slice(start + ticks.length, open).replace(/\n/g, ' ');
      if (/^ .*[^ ].* $/.test(code)) code = code.slice(1, -1);
      return { code, end };
    }
    from = end;
  }
  return null;
}

// 강조를 닫는 위치를 찾는다. 코드와 이스케이프는 건너뛰고, *와 **의 중첩을 구분한다.
function findClosing(text, from, char, size) {
  let innerOpen = false;
  let i = from;
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2;
      continue;
    }
    if (text[i] === '`') {
      const span = matchCodeSpan(text, i);
      if (span) {
        i = span.end;
      } else {
        while (text[i] === '`') i += 1;
      }
      continue;
    }
    if (text[i] !== char) {
      i += 1;
      continue;
    }
    let run = 0;
    while (text[i + run] === char) run += 1;
    const canClose = i > from && !/\s/.test(text[i - 1])
      && (char !== '_' || !WORD.test(text[i + run] || ''));
    if (char === '~') {
      if (run === size && canClose) return i;
    } else if (run >= 3) {
      if (canClose) return innerOpen ? i + (3 - size) : i;
    } else if (run === size) {
      if (canClose) return i;
    } else {
      innerOpen = !innerOpen;
    }
    i += run;
  }
  return -1;
}

function matchEmphasis(text, start) {
  const char = text[start];
  let run = 0;
  while (text[start + run] === char) run += 1;
  const next = text[start + run];
  if (next === undefined || /\s/.test(next)) return null;
  if (char === '_' && WORD.test(text[start - 1] || '')) return null;

  if (char === '~') {
    if (run !== 2) return null;
    const close = findClosing(text, start + 2, char, 2);
    if (close === -1) return null;
    return { tag: 'del', body: text.slice(start + 2, close), end: close + 2 };
  }

  if (run === 3) {
    const close = text.indexOf(char.repeat(3), start + 3);
    if (close !== -1) {
      return { tag: 'both', body: text.slice(start + 3, close), end: close + 3 };
    }
  }
  if (run > 3) return null;
  // ***a** b* 처럼 섞인 경우에는 바깥쪽 *부터 연다.
  const size = run === 2 ? 2 : 1;
  const close = findClosing(text, start + size, char, size);
  if (close === -1) return null;
  return {
    tag: size === 2 ? 'strong' : 'em',
    body: text.slice(start + size, close),
    end: close + size,
  };
}

function matchLink(text, start) {
  let depth = 0;
  let i = start;
  for (; i < text.length; i += 1) {
    if (text[i] === '\\') {
      i += 1;
    } else if (text[i] === '`') {
      const span = matchCodeSpan(text, i);
      if (span) i = span.end - 1;
    } else if (text[i] === '[') {
      depth += 1;
    } else if (text[i] === ']') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  if (i >= text.length || text[i + 1] !== '(') return null;
  const target = /^\(\s*(?:<([^<>\n]*)>|([^\s()<]*(?:\([^\s()]*\)[^\s()]*)*))(?:\s+"([^"]*)")?\s*\)/
    .exec(text.slice(i + 1));
  if (!target) return null;
  return {
    label: text.slice(start + 1, i),
    url: target[1] ?? target[2],
    title: target[3],
    end: i + 1 + target[0].length,
  };
}

function plainText(text) {
  return renderInline(text)
    .replace(/<img[^>]*?alt="([^"]*)"[^>]*>/g, '$1')
    .replace(/<[^>]+>/g, '');
}

function renderInline(text, insideLink = false) {
  let html = '';
  let i = 0;
  while (i < text.length) {
    const char = text[i];

    if (char === '\\') {
      const next = text[i + 1];
      if (next === '\n') {
        html += '<br>\n';
        i += 2;
        continue;
      }
      if (next !== undefined && PUNCTUATION.test(next)) {
        html += escapeHtml(next);
        i += 2;
        continue;
      }
    }

    if (char === '`') {
      const span = matchCodeSpan(text, i);
      if (span) {
        html += `<code>${escapeHtml(span.code)}</code>`;
        i = span.end;
      } else {
        while (text[i] === '`') {
          html += '`';
          i += 1;
        }
      }
      continue;
    }

    if (char === '!' && text[i + 1] === '[') {
      const image = matchLink(text, i + 1);
      const src = image && safeUrl(image.url);
      if (src) {
        const title = image.title ? ` title="${escapeHtml(image.title)}"` : '';
        html += `<img src="${escapeHtml(src)}" alt="${plainText(image.label)}"${title} loading="lazy">`;
        i = image.end;
        continue;
      }
    }

    if (char === '[' && !insideLink) {
      const link = matchLink(text, i);
      const href = link && safeUrl(link.url);
      if (href) {
        const title = link.title ? ` title="${escapeHtml(link.title)}"` : '';
        html += `<a href="${escapeHtml(toPageUrl(href))}"${title}>${renderInline(link.label, true)}</a>`;
        i = link.end;
        continue;
      }
    }

    if ('*_~'.includes(char)) {
      const match = matchEmphasis(text, i);
      if (match) {
        const body = renderInline(match.body, insideLink);
        html += match.tag === 'both'
          ? `<em><strong>${body}</strong></em>`
          : `<${match.tag}>${body}</${match.tag}>`;
        i = match.end;
      } else {
        while (text[i] === char) {
          html += char;
          i += 1;
        }
      }
      continue;
    }

    if (char === ' ') {
      const lineBreak = /^ {2,}\n/.exec(text.slice(i, i + 80));
      if (lineBreak) {
        html += '<br>\n';
        i += lineBreak[0].length;
        continue;
      }
    }

    html += escapeHtml(char);
    i += 1;
  }
  return html;
}

/* ---------- 블록 ---------- */

function expandIndent(line) {
  let width = 0;
  let i = 0;
  for (; line[i] === ' ' || line[i] === '\t'; i += 1) {
    width += line[i] === '\t' ? 4 - (width % 4) : 1;
  }
  return ' '.repeat(width) + line.slice(i);
}

function indentOf(line) {
  return /^ */.exec(expandIndent(line))[0].length;
}

function removeIndent(line, size) {
  const expanded = expandIndent(line);
  return expanded.slice(Math.min(size, indentOf(line)));
}

const isBlank = (line) => line.trim() === '';

function splitRow(line) {
  const row = line.trim().replace(/^\|/, '');
  const cells = [];
  let cell = '';
  for (let i = 0; i < row.length; i += 1) {
    if (row[i] === '\\' && row[i + 1] === '|') {
      cell += '|';
      i += 1;
    } else if (row[i] === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += row[i];
    }
  }
  if (cell.trim() !== '') cells.push(cell.trim());
  return cells;
}

function isTableStart(lines, i) {
  const divider = lines[i + 1];
  if (!lines[i].includes('|') || divider === undefined || !divider.includes('|')) return false;
  const cells = splitRow(divider);
  return cells.length > 0
    && cells.every((cell) => /^:?-+:?$/.test(cell))
    && cells.length === splitRow(lines[i]).length;
}

// 문단 중간에서도 새 블록을 시작할 수 있는 줄인지 확인한다.
function interruptsParagraph(lines, i) {
  const line = lines[i];
  const item = LIST_ITEM.exec(expandIndent(line));
  return FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line)
    || isTableStart(lines, i)
    || Boolean(item && item[4] && (!/^\d/.test(item[2]) || /^1[.)]$/.test(item[2])));
}

function headingId(text, usedIds) {
  const base = plainText(text)
    .replace(/&(?:amp|lt|gt|quot);/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-') || 'section';
  let id = base;
  for (let n = 1; usedIds.has(id); n += 1) id = `${base}-${n}`;
  usedIds.add(id);
  return id;
}

function parseFence(lines, start) {
  const [, marker, info] = FENCE.exec(lines[start]);
  const indent = indentOf(lines[start]);
  const closing = new RegExp(`^ {0,3}${marker[0]}{${marker.length},}[ \\t]*$`);
  const code = [];
  let i = start + 1;
  while (i < lines.length && !closing.test(lines[i])) {
    code.push(indent ? removeIndent(lines[i], indent) : lines[i]);
    i += 1;
  }
  const language = info.trim().split(/\s+/)[0];
  const attribute = language ? ` class="language-${escapeHtml(language)}"` : '';
  const body = code.length ? `${escapeHtml(code.join('\n'))}\n` : '';
  return { html: `<pre tabindex="0"><code${attribute}>${body}</code></pre>`, next: i + 1 };
}

function parseTable(lines, start) {
  const header = splitRow(lines[start]);
  const aligns = splitRow(lines[start + 1]).map((cell) => {
    if (/^:.*:$/.test(cell)) return 'center';
    if (cell.endsWith(':')) return 'right';
    return '';
  });
  const renderRow = (cells, tag) => {
    const columns = header.map((_, n) => {
      const attribute = aligns[n] ? ` class="align-${aligns[n]}"` : '';
      return `<${tag}${attribute}>${renderInline(cells[n] || '')}</${tag}>`;
    });
    return `<tr>${columns.join('')}</tr>`;
  };
  const rows = [];
  let i = start + 2;
  while (i < lines.length && !isBlank(lines[i]) && lines[i].includes('|')) {
    rows.push(renderRow(splitRow(lines[i]), 'td'));
    i += 1;
  }
  const body = rows.length ? `\n<tbody>\n${rows.join('\n')}\n</tbody>` : '';
  const html = '<div class="table-scroll" role="region" aria-label="표" tabindex="0"><table>\n'
    + `<thead>\n${renderRow(header, 'th')}\n</thead>${body}\n</table></div>`;
  return { html, next: i };
}

function parseQuote(lines, start, usedIds) {
  const inner = [];
  let i = start;
  while (i < lines.length && !isBlank(lines[i])) {
    if (!QUOTE.test(lines[i]) && interruptsParagraph(lines, i)) break;
    inner.push(lines[i].replace(QUOTE, ''));
    i += 1;
  }
  return { html: `<blockquote>\n${renderBlocks(inner, usedIds)}\n</blockquote>`, next: i };
}

function parseList(lines, start, usedIds) {
  const first = LIST_ITEM.exec(expandIndent(lines[start]));
  const baseIndent = first[1].length;
  const kind = first[2].slice(-1);
  const ordered = /^\d/.test(first[2]);
  const items = [];
  let loose = false;
  let i = start;

  while (i < lines.length) {
    const match = LIST_ITEM.exec(expandIndent(lines[i]));
    if (!match || RULE.test(lines[i]) || match[2].slice(-1) !== kind) break;
    if (Math.abs(match[1].length - baseIndent) > 1) break;

    const gap = match[3] && match[3].length <= 4 ? match[3].length : 1;
    const contentIndent = match[1].length + match[2].length + gap;
    const itemLines = [match[3] ? match[3].slice(gap) + match[4] : ''];
    i += 1;

    while (i < lines.length) {
      if (isBlank(lines[i])) {
        let next = i;
        while (next < lines.length && isBlank(lines[next])) next += 1;
        if (next >= lines.length || indentOf(lines[next]) < baseIndent + 2) break;
        itemLines.push('');
        i += 1;
      } else if (indentOf(lines[i]) >= baseIndent + 2) {
        itemLines.push(removeIndent(lines[i], contentIndent));
        i += 1;
      } else if (LIST_ITEM.test(expandIndent(lines[i])) || interruptsParagraph(lines, i)
        || isBlank(lines[i - 1])) {
        break;
      } else {
        itemLines.push(lines[i].trim());
        i += 1;
      }
    }

    const blocks = parseBlocks(itemLines, usedIds);
    if (blocks.filter((block) => block.paragraph !== undefined).length > 1) loose = true;
    items.push(blocks);

    let next = i;
    while (next < lines.length && isBlank(lines[next])) next += 1;
    if (next > i && next < lines.length) {
      const following = LIST_ITEM.exec(expandIndent(lines[next]));
      const continues = following && !RULE.test(lines[next])
        && following[2].slice(-1) === kind
        && Math.abs(following[1].length - baseIndent) <= 1;
      if (!continues) break;
      loose = true;
      i = next;
    }
  }

  const tag = ordered ? 'ol' : 'ul';
  const number = ordered ? Number.parseInt(first[2], 10) : 1;
  const attribute = number !== 1 ? ` start="${number}"` : '';
  const body = items.map((blocks) => {
    const content = blocks.map((block) => {
      if (block.paragraph === undefined) return block.html;
      return loose ? `<p>${block.paragraph}</p>` : block.paragraph;
    });
    return `<li>${content.join('\n')}</li>`;
  });
  return { html: `<${tag}${attribute}>\n${body.join('\n')}\n</${tag}>`, next: i };
}

function parseBlocks(lines, usedIds) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    let result = null;

    if (isBlank(line)) {
      i += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (FENCE.test(line)) {
      result = parseFence(lines, i);
    } else if (heading) {
      const level = heading[1].length;
      const text = (heading[2] || '').trim().replace(/(?:^|[ \t]+)#+$/, '');
      const id = escapeHtml(headingId(text, usedIds));
      result = { html: `<h${level} id="${id}">${renderInline(text)}</h${level}>`, next: i + 1 };
    } else if (RULE.test(line)) {
      result = { html: '<hr>', next: i + 1 };
    } else if (QUOTE.test(line)) {
      result = parseQuote(lines, i, usedIds);
    } else if (LIST_ITEM.test(expandIndent(line))) {
      result = parseList(lines, i, usedIds);
    } else if (isTableStart(lines, i)) {
      result = parseTable(lines, i);
    }

    if (result) {
      blocks.push({ html: result.html });
      i = result.next;
      continue;
    }

    const paragraph = [line.trimStart()];
    i += 1;
    while (i < lines.length && !isBlank(lines[i]) && !interruptsParagraph(lines, i)) {
      paragraph.push(lines[i].trimStart());
      i += 1;
    }
    blocks.push({ paragraph: renderInline(paragraph.join('\n').trimEnd()) });
  }
  return blocks;
}

function renderBlocks(lines, usedIds) {
  return parseBlocks(lines, usedIds)
    .map((block) => (block.paragraph === undefined ? block.html : `<p>${block.paragraph}</p>`))
    .join('\n');
}

function renderMarkdown(source) {
  return renderBlocks(source.replace(/\r\n?/g, '\n').split('\n'), new Set());
}

module.exports = { renderMarkdown, escapeHtml };
