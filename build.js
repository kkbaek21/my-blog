'use strict';

const fs = require('node:fs');
const os = require('node:os');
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

// 미리보기 이미지가 없으면 앱 화면을 iframe으로 작게 보여준다. 누르면 카드 링크로 앱이 열린다.
function renderApp({ slug, title, description, preview }) {
  const url = `apps/${slug}/`;
  const media = preview
    ? `<img src="${escapeHtml(url + preview.split('/').map(encodeURIComponent).join('/'))}" alt="" loading="lazy">`
    : `<iframe src="${url}index.html" title="${escapeHtml(title)} 미리보기" loading="lazy" tabindex="-1" aria-hidden="true" inert></iframe>`;
  return `<li class="app-card">
  <div class="app-preview">${media}</div>
  <h3><a href="${url}index.html">${escapeHtml(title)}</a></h3>
  <p class="post-description">${escapeHtml(description)}</p>
</li>`;
}

function renderApps(apps) {
  return `<section class="category" id="apps">
  <h2>웹앱</h2>
  <ul class="app-list">
${apps.map(renderApp).join('\n')}
  </ul>
</section>`;
}

function renderIndex(posts, apps) {
  const recent = posts.filter((post) => !post.category);
  const categories = groupByCategory(posts);
  const parts = [];
  if (categories.length || apps.length) {
    const links = categories
      .map(({ name, id, posts: items }) => `<a href="#${id}">${escapeHtml(name)} ${items.length}</a>`);
    if (apps.length) links.unshift(`<a href="#apps">웹앱 ${apps.length}</a>`);
    parts.push(`<nav class="category-nav" aria-label="분류">${links.join('')}</nav>`);
  }
  if (recent.length) parts.push(`<ul class="post-list">\n${recent.map(renderListItem).join('\n')}\n</ul>`);
  if (posts.length === 0) parts.push('<p>아직 글이 없습니다.</p>');
  if (apps.length) parts.push(renderApps(apps));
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

// apps/{앱이름}/app.json의 title, description, preview(선택)로 메인 페이지 카드를 만든다.
// app.json이 없는 앱은 아직 준비 중으로 보고 사이트에 올리지 않는다.
function readApps(appsDir) {
  if (!fs.existsSync(appsDir)) return [];
  const apps = [];
  const problems = [];
  const folders = fs.readdirSync(appsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => entry.name)
    .sort();
  for (const slug of folders) {
    const dir = path.join(appsDir, slug);
    if (!fs.existsSync(path.join(dir, 'app.json'))) {
      console.warn(`apps/${slug}: app.json이 없어 사이트에 올리지 않습니다`);
      continue;
    }
    try {
      apps.push({ ...readApp(dir, slug), slug });
    } catch (error) {
      problems.push(`apps/${slug}: ${error.message}`);
    }
  }
  if (problems.length) throw new Error(problems.join('\n'));
  return apps;
}

function readApp(dir, slug) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
    throw new Error('폴더 이름은 영문 소문자, 숫자, 하이픈만 쓸 수 있습니다');
  }
  let info;
  try {
    info = JSON.parse(fs.readFileSync(path.join(dir, 'app.json'), 'utf8'));
  } catch {
    throw new Error('app.json이 올바른 JSON이 아닙니다');
  }
  const { title, description, preview } = info ?? {};
  for (const [key, value] of Object.entries({ title, description })) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`app.json에 ${key}이(가) 필요합니다`);
  }
  if (!fs.existsSync(path.join(dir, 'index.html'))) throw new Error('index.html이 없습니다');
  if (preview !== undefined) {
    const inside = typeof preview === 'string' && !path.isAbsolute(preview)
      && !preview.split(/[\\/]/).includes('..');
    if (!inside || !fs.statSync(path.join(dir, preview), { throwIfNoEntry: false })?.isFile()) {
      throw new Error('app.json의 preview는 앱 폴더 안에 있는 이미지 파일이어야 합니다');
    }
  }
  return { title, description, preview };
}

// 앱 폴더 맨 위의 작업 문서(spec.md, review.md 등)와 app.json은 올리지 않는다.
function copyApp(from, to) {
  fs.cpSync(from, to, {
    recursive: true,
    filter: (source) => {
      const file = path.relative(from, source);
      return !/^(app\.json|[^\\/]+\.md)$/i.test(file) && !path.basename(file).startsWith('.');
    },
  });
}

function build(root = __dirname) {
  const dist = path.join(root, 'dist');
  const readTemplate = (name) => fs.readFileSync(path.join(root, 'templates', name), 'utf8');
  const posts = readPosts(path.join(root, 'posts'));
  const apps = readApps(path.join(root, 'apps'));
  const site = {
    siteTitle: escapeHtml(SITE.title),
    siteDescription: escapeHtml(SITE.description),
  };

  // 모든 페이지를 먼저 만들어, 오류가 나면 기존 dist/를 그대로 둔다.
  const pages = new Map();
  pages.set('index.html', fillTemplate(readTemplate('index.html'), {
    ...site,
    posts: renderIndex(posts, apps),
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

  // 복사하다가 실패해도 기존 dist/가 남도록, 임시 폴더에 모두 만든 뒤 바꾼다.
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'my-blog-dist-'));
  try {
    fs.mkdirSync(path.join(staging, 'posts'));
    fs.cpSync(path.join(root, 'assets'), path.join(staging, 'assets'), { recursive: true });
    for (const { slug } of apps) {
      copyApp(path.join(root, 'apps', slug), path.join(staging, 'apps', slug));
    }
    for (const [file, html] of pages) fs.writeFileSync(path.join(staging, file), html);

    fs.rmSync(dist, { recursive: true, force: true, maxRetries: 3 });
    fs.mkdirSync(dist);
    fs.cpSync(staging, dist, { recursive: true });
  } finally {
    fs.rmSync(staging, { recursive: true, force: true, maxRetries: 3 });
  }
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
