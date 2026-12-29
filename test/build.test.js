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

test('글이 없어도 빌드된다', (t) => {
  const { root, read } = setup(t, {});
  build(root);
  assert.match(read('index.html'), /아직 글이 없습니다/);
});
