'use strict';

function isRealDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

// 글 맨 위의 --- 블록을 읽는다. 문제가 있으면 이유를 담은 Error를 던진다.
function parsePost(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = /^---[ \t]*\n([\s\S]*?)(?:^|\n)---[ \t]*(?:\n|$)/.exec(text);
  if (!match) throw new Error('맨 위에 ---로 감싼 글 정보가 없습니다');

  const data = {};
  for (const line of match[1].split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    const colon = line.indexOf(':');
    if (colon === -1) throw new Error(`글 정보를 읽을 수 없습니다: ${line.trim()}`);
    const value = line.slice(colon + 1).trim();
    data[line.slice(0, colon).trim()] = value.replace(/^(["'])(.*)\1$/, '$2');
  }

  if (!data.title) throw new Error('title이 없습니다');
  if (!data.date) throw new Error('date가 없습니다');
  if (!isRealDate(data.date)) throw new Error(`date는 YYYY-MM-DD 형식의 실제 날짜여야 합니다: ${data.date}`);
  if (data.draft && !/^(true|false)$/.test(data.draft)) {
    throw new Error(`draft는 true 또는 false여야 합니다: ${data.draft}`);
  }

  if (data.order && !/^\d+$/.test(data.order)) {
    throw new Error(`order는 0 이상의 정수여야 합니다: ${data.order}`);
  }

  return {
    title: data.title,
    date: data.date,
    description: data.description || '',
    tags: (data.tags || '').split(',').map((tag) => tag.trim()).filter(Boolean),
    category: data.category || '',
    order: data.order ? Number(data.order) : Infinity,
    draft: data.draft === 'true',
    body: text.slice(match[0].length),
  };
}

module.exports = { parsePost };
