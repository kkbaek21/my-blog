'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../build.js');

const project = path.join(__dirname, '..');

function setup(t, posts) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'my-blog-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['templates', 'assets']) {
    fs.cpSync(path.join(project, dir), path.join(root, dir), { recursive: true });
  }
  fs.mkdirSync(path.join(root, 'posts'));
  for (const [name, text] of Object.entries(posts)) {
    fs.writeFileSync(path.join(root, 'posts', name), text);
  }
  return { root, read: (file) => fs.readFileSync(path.join(root, 'dist', file), 'utf8') };
}

const post = (title, date, extra = '') => `---\ntitle: ${title}\ndate: ${date}\n${extra}---\n본문`;

test('최신순으로 정렬하고 초안은 제외한다', (t) => {
  const { root, read } = setup(t, {
    'old.md': post('옛 글', '2025-01-01'),
    'new.md': post('새 글', '2026-01-01'),
    'draft.md': post('초안', '2026-02-01', 'draft: true\n'),
  });
  assert.deepEqual(build(root).map((item) => item.slug), ['new', 'old']);
  const index = read('index.html');
  assert.ok(index.indexOf('새 글') < index.indexOf('옛 글'));
  assert.doesNotMatch(index, /초안/);
  assert.equal(fs.existsSync(path.join(root, 'dist/posts/draft.html')), false);
  assert.ok(fs.existsSync(path.join(root, 'dist/assets/style.css')));
});

test('제목의 HTML과 $ 기호를 그대로 보여준다', (t) => {
  const { root, read } = setup(t, { 'a.md': post('<b>$& {{date}}: 제목', '2026-01-01') });
  build(root);
  assert.match(read('posts/a.html'), /<h1>&lt;b&gt;\$&amp; \{\{date\}\}: 제목<\/h1>/);
  assert.doesNotMatch(read('index.html'), /<b>/);
});

test('잘못된 글은 파일 이름을 알리고 기존 dist를 지우지 않는다', (t) => {
  const { root, read } = setup(t, { 'good.md': post('좋은 글', '2026-01-01') });
  build(root);
  const write = (name, text) => fs.writeFileSync(path.join(root, 'posts', name), text);
  write('no-title.md', '---\ndate: 2026-01-01\n---\n');
  write('no-date.md', '---\ntitle: a\n---\n');
  write('bad-date.md', post('a', '2026-02-30'));
  write('no-info.md', '본문만');
  write('Bad_Name.md', post('a', '2026-01-01'));
  assert.throws(() => build(root), (error) => {
    for (const name of ['no-title', 'no-date', 'bad-date', 'no-info', 'Bad_Name']) {
      assert.match(error.message, new RegExp(`posts/${name}\\.md: `));
    }
    assert.doesNotMatch(error.message, /good/);
    return true;
  });
  assert.match(read('index.html'), /좋은 글/);
});

test('파일 복사에 실패해도 기존 dist를 지우지 않는다', (t) => {
  const { root, read } = setup(t, { 'good.md': post('좋은 글', '2026-01-01') });
  build(root);
  fs.rmSync(path.join(root, 'assets'), { recursive: true });
  assert.throws(() => build(root), /assets/);
  assert.match(read('index.html'), /좋은 글/);
  assert.ok(fs.existsSync(path.join(root, 'dist/assets/style.css')));
});

test('글이 없어도 빌드된다', (t) => {
  const { root, read } = setup(t, {});
  build(root);
  assert.match(read('index.html'), /아직 글이 없습니다/);
});

test('category가 있는 글은 분류로 묶고 order 순서로 보여준다', (t) => {
  const { root, read } = setup(t, {
    'plain.md': post('보통 글', '2026-01-01'),
    'b.md': post('둘째', '2026-01-03', 'category: <사전>\norder: 2\n'),
    'a.md': post('첫째', '2026-01-02', 'category: <사전>\norder: 1\n'),
  });
  build(root);
  const index = read('index.html');
  const recent = /<ul class="post-list">[\s\S]*?\n<\/ul>/.exec(index)[0];
  assert.match(recent, /보통 글/);
  assert.doesNotMatch(recent, /첫째|둘째/);
  assert.match(index, /<a href="#category-1">&lt;사전&gt; 2<\/a>/);
  assert.ok(index.indexOf('첫째') < index.indexOf('둘째'));
});

test('order가 정수가 아니면 빌드를 실패시킨다', (t) => {
  const { root } = setup(t, { 'a.md': post('a', '2026-01-01', 'order: 첫째\n') });
  assert.throws(() => build(root), /posts\/a\.md: order/);
});

function addApp(root, slug, files) {
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(root, 'apps', slug, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, text);
  }
}

const appInfo = (extra) => JSON.stringify({ title: '앱', description: '설명', ...extra });

test('웹앱을 dist에 복사하고 메인 페이지에 카드를 넣는다', (t) => {
  const { root, read } = setup(t, { 'a.md': post('글', '2026-01-01') });
  addApp(root, 'timer', {
    'index.html': '타이머',
    'js/main.js': '1',
    'data/guide.md': '앱이 쓰는 문서',
    'spec.md': '계획',
    'review.md': '검토',
    '.env': '비밀',
    'app.json': appInfo({ title: '<타이머>', description: 'a & b' }),
  });
  addApp(root, 'memo', {
    'index.html': '메모',
    'preview 1.png': '',
    'app.json': appInfo({ preview: 'preview 1.png' }),
  });
  build(root);
  assert.equal(read('apps/timer/index.html'), '타이머');
  assert.equal(read('apps/timer/js/main.js'), '1');
  assert.equal(read('apps/timer/data/guide.md'), '앱이 쓰는 문서');
  for (const file of ['spec.md', 'review.md', 'app.json', '.env']) {
    assert.equal(fs.existsSync(path.join(root, 'dist/apps/timer', file)), false, file);
  }
  const index = read('index.html');
  assert.match(index, /<a href="#apps">웹앱 2<\/a>/);
  assert.match(index, /<a href="apps\/timer\/index\.html">&lt;타이머&gt;<\/a>/);
  assert.match(index, /a &amp; b/);
  assert.match(index, /<iframe src="apps\/timer\/index\.html"/);
  assert.match(index, /<img src="apps\/memo\/preview%201\.png"/);
});

test('app.json이 없는 앱은 올리지 않는다', (t) => {
  t.mock.method(console, 'warn', () => {});
  const { root, read } = setup(t, {});
  addApp(root, 'wip', { 'index.html': '작업 중' });
  build(root);
  assert.equal(fs.existsSync(path.join(root, 'dist/apps')), false);
  assert.doesNotMatch(read('index.html'), /id="apps"/);
  assert.match(console.warn.mock.calls[0].arguments[0], /apps\/wip/);
});

test('잘못된 앱은 폴더 이름을 알리고 빌드를 실패시킨다', (t) => {
  const { root } = setup(t, {});
  addApp(root, 'bad-json', { 'index.html': '', 'app.json': '{' });
  addApp(root, 'null-json', { 'index.html': '', 'app.json': 'null' });
  addApp(root, 'no-title', { 'index.html': '', 'app.json': '{"description":"a"}' });
  addApp(root, 'no-index', { 'app.json': appInfo() });
  addApp(root, 'no-image', { 'index.html': '', 'app.json': appInfo({ preview: 'x.png' }) });
  addApp(root, 'outside', { 'index.html': '', 'app.json': appInfo({ preview: '../no-title/index.html' }) });
  addApp(root, 'Bad_Name', { 'index.html': '', 'app.json': appInfo() });
  assert.throws(() => build(root), (error) => {
    for (const name of ['bad-json', 'null-json', 'no-title', 'no-index', 'no-image', 'outside', 'Bad_Name']) {
      assert.match(error.message, new RegExp(`apps/${name}: `));
    }
    return true;
  });
});
