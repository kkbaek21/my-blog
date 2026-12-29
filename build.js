'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { renderMarkdown, escapeHtml } = require('./lib/markdown.js');
const { parsePost } = require('./lib/front-matter.js');

// 블로그 이름과 소개는 여기서 바꾼다.
const SITE = {
  title: 'my-blog',
  description: '생각과 배움을 기록하는 블로그',
};

function fillTemplate(template, values) {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`템플릿에 알 수 없는 항목이 있습니다: {{${key}}}`);
    return values[key];
  });
}

function formatDate(date) {
  const [year, month, day] = date.split('-').map(Number);
  return `${year}년 ${month}월 ${day}일`;
}

function renderTags(tags) {
  if (tags.length === 0) return '';
  const items = tags.map((tag) => `<li>${escapeHtml(tag)}</li>`).join('');
  return `<ul class="tags" aria-label="태그">${items}</ul>`;
}

function renderListItem(post) {
  const description = post.description
    ? `<p class="post-description">${escapeHtml(post.description)}</p>`
    : '';
  return `<li class="post-item">
  <time datetime="${post.date}">${formatDate(post.date)}</time>
  <h2><a href="posts/${post.slug}.html">${escapeHtml(post.title)}</a></h2>
  ${description}
  ${renderTags(post.tags)}
</li>`;
}

// category가 있는 글은 분류별로 묶고 order 순서로 보여준다.
function groupByCategory(posts) {
  const groups = new Map();
  for (const post of posts.filter((item) => item.category)) {
    if (!groups.has(post.category)) groups.set(post.category, []);
    groups.get(post.category).push(post);
  }
  return [...groups]
    .sort(([a], [b]) => a.localeCompare(b, 'ko'))
    .map(([name, items], index) => ({
      name,
      id: `category-${index + 1}`,
      posts: items.sort((a, b) => (a.order === b.order ? 0 : a.order - b.order)
        || a.title.localeCompare(b.title, 'ko')),
    }));
}

function renderCategory({ name, id, posts }) {
  const items = posts.map((post) => {
    const description = post.description
      ? `<p class="post-description">${escapeHtml(post.description)}</p>`
      : '';
    return `<li><h3><a href="posts/${post.slug}.html">${escapeHtml(post.title)}</a></h3>${description}</li>`;
  });
  return `<section class="category" id="${id}">
  <h2>${escapeHtml(name)}</h2>
  <ul class="category-list">
${items.join('\n')}
  </ul>
</section>`;
}

function renderIndex(posts) {
  if (posts.length === 0) return '<p>아직 글이 없습니다.</p>';
  const recent = posts.filter((post) => !post.category);
  const categories = groupByCategory(posts);
  const parts = [];
  if (categories.length) {
    const links = categories
      .map(({ name, id, posts: items }) => `<a href="#${id}">${escapeHtml(name)} ${items.length}</a>`);
    parts.push(`<nav class="category-nav" aria-label="분류">${links.join('')}</nav>`);
  }
  if (recent.length) parts.push(`<ul class="post-list">\n${recent.map(renderListItem).join('\n')}\n</ul>`);
  parts.push(...categories.map(renderCategory));
  return parts.join('\n');
}

function readPosts(postsDir) {
  const files = fs.existsSync(postsDir)
    ? fs.readdirSync(postsDir).filter((file) => file.toLowerCase().endsWith('.md'))
    : [];
  const posts = [];
  const problems = [];
  for (const file of files) {
    try {
      if (!/^[a-z0-9]+(-[a-z0-9]+)*\.md$/.test(file)) {
        throw new Error('파일 이름은 영문 소문자, 숫자, 하이픈만 쓸 수 있습니다');
      }
      const post = parsePost(fs.readFileSync(path.join(postsDir, file), 'utf8'));
      posts.push({ ...post, slug: file.slice(0, -3) });
    } catch (error) {
      problems.push(`posts/${file}: ${error.message}`);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
  return posts
    .filter((post) => !post.draft)
    .sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}

function build(root = __dirname) {
  const dist = path.join(root, 'dist');
  const readTemplate = (name) => fs.readFileSync(path.join(root, 'templates', name), 'utf8');
  const posts = readPosts(path.join(root, 'posts'));
  const site = {
    siteTitle: escapeHtml(SITE.title),
    siteDescription: escapeHtml(SITE.description),
  };

  // 모든 페이지를 먼저 만들어, 오류가 나면 기존 dist/를 그대로 둔다.
  const pages = new Map();
  pages.set('index.html', fillTemplate(readTemplate('index.html'), {
    ...site,
    posts: renderIndex(posts),
  }));
  const postTemplate = readTemplate('post.html');
  for (const post of posts) {
    pages.set(`posts/${post.slug}.html`, fillTemplate(postTemplate, {
      ...site,
      title: escapeHtml(post.title),
      description: escapeHtml(post.description || post.title),
      date: post.date,
      dateText: formatDate(post.date),
      tags: renderTags(post.tags),
      content: renderMarkdown(post.body),
    }));
  }

  fs.rmSync(dist, { recursive: true, force: true, maxRetries: 3 });
  fs.mkdirSync(path.join(dist, 'posts'), { recursive: true });
  fs.cpSync(path.join(root, 'assets'), path.join(dist, 'assets'), { recursive: true });
  for (const [file, html] of pages) fs.writeFileSync(path.join(dist, file), html);
  return posts;
}

if (require.main === module) {
  try {
    const posts = build();
    console.log(`글 ${posts.length}개를 변환했습니다. dist/index.html을 열어 확인하세요.`);
  } catch (error) {
    console.error(`빌드 실패\n${error.message}`);
    process.exitCode = 1;
  }
}

module.exports = { build };
