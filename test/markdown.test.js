'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { renderMarkdown } = require('../lib/markdown.js');

const cases = [
  ['문단과 줄바꿈', '첫 줄\n둘째 줄  \n셋째 줄', '<p>첫 줄\n둘째 줄<br>\n셋째 줄</p>'],
  ['제목과 앵커', '## 안녕 `코드`\n## 안녕 코드', '<h2 id="안녕-코드">안녕 <code>코드</code></h2>\n<h2 id="안녕-코드-1">안녕 코드</h2>'],
  ['한글 조사가 붙은 굵게', '**굵게**는 *기울임*이다', '<p><strong>굵게</strong>는 <em>기울임</em>이다</p>'],
  ['굵게와 기울임 중첩', '*a **b***, **a *b***, ***c***', '<p><em>a <strong>b</strong></em>, <strong>a <em>b</em></strong>, <em><strong>c</strong></em></p>'],
  ['굵게로 시작하는 기울임', '***a** b*', '<p><em><strong>a</strong> b</em></p>'],
  ['강조가 아닌 기호', '2 * 3 * 4, snake_case_name, **열림', '<p>2 * 3 * 4, snake_case_name, **열림</p>'],
  ['강조 안의 코드', '**a `**` b**', '<p><strong>a <code>**</code> b</strong></p>'],
  ['취소선', '~~지움~~', '<p><del>지움</del></p>'],
  ['이스케이프', '\\*별표\\* \\<', '<p>*별표* &lt;</p>'],
  ['코드 속 백틱', '`` a ` b ``', '<p><code>a ` b</code></p>'],
  ['링크', '[이름](https://example.com/a_(b)?x=1&y=2 "제목")', '<p><a href="https://example.com/a_(b)?x=1&amp;y=2" title="제목">이름</a></p>'],
  ['다른 글 링크', '[글](other.md#절)', '<p><a href="other.html#절">글</a></p>'],
  ['외부 .md 링크', '[글](https://example.com/a.md)', '<p><a href="https://example.com/a.md">글</a></p>'],
  ['이미지', '![설명 "따옴표"](../assets/images/a.png)', '<p><img src="../assets/images/a.png" alt="설명 &quot;따옴표&quot;" loading="lazy"></p>'],
  ['구분선', '글\n\n---', '<p>글</p>\n<hr>'],
  ['인용', '> 첫 줄\n> - 항목', '<blockquote>\n<p>첫 줄</p>\n<ul>\n<li>항목</li>\n</ul>\n</blockquote>'],
  ['중첩 목록', '- a\n  - b\n- c', '<ul>\n<li>a\n<ul>\n<li>b</li>\n</ul></li>\n<li>c</li>\n</ul>'],
  ['탭으로 중첩한 목록', '1. a\n\t- b', '<ol>\n<li>a\n<ul>\n<li>b</li>\n</ul></li>\n</ol>'],
  ['간격이 있는 목록', '- a\n\n- b', '<ul>\n<li><p>a</p></li>\n<li><p>b</p></li>\n</ul>'],
  ['시작 번호', '3. a\n4. b', '<ol start="3">\n<li>a</li>\n<li>b</li>\n</ol>'],
  ['목록 뒤 문단', '- a\n\n문단', '<ul>\n<li>a</li>\n</ul>\n<p>문단</p>'],
  ['목록 안 코드 블록', '- a\n\n  ```\n  x\n\n    y\n  ```', '<ul>\n<li>a\n<pre tabindex="0"><code>x\n\n  y\n</code></pre></li>\n</ul>'],
  ['코드 블록은 해석하지 않음', '```html\n# **a** <b>\n```', '<pre tabindex="0"><code class="language-html"># **a** &lt;b&gt;\n</code></pre>'],
  ['닫지 않은 코드 블록', '```\na', '<pre tabindex="0"><code>a\n</code></pre>'],
  ['Windows 줄바꿈', '# a\r\n\r\nb', '<h1 id="a">a</h1>\n<p>b</p>'],
];

for (const [name, source, expected] of cases) {
  test(name, () => assert.equal(renderMarkdown(source), expected));
}

test('표의 정렬과 셀 속 세로줄', () => {
  const html = renderMarkdown('| a | b |\n| --- | ---: |\n| `x\\|y` | 1 |\n| 빈 칸 |');
  assert.match(html, /<th>a<\/th><th class="align-right">b<\/th>/);
  assert.match(html, /<td><code>x\|y<\/code><\/td><td class="align-right">1<\/td>/);
  assert.match(html, /<td>빈 칸<\/td><td class="align-right"><\/td>/);
});

test('HTML 태그는 글자로 보여준다', () => {
  const html = renderMarkdown('<script>alert(1)</script>\n\n# <img src=x>');
  assert.doesNotMatch(html, /<script|<img/);
});

test('허용하지 않은 주소는 링크로 만들지 않는다', () => {
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', '//evil.example', '< javascript:alert(1)>', 'java\tscript:x']) {
    const html = renderMarkdown(`[a](${url}) ![a](${url})`);
    assert.doesNotMatch(html, /<a |<img /, url);
  }
});

test('속성에서 빠져나올 수 없다', () => {
  const html = renderMarkdown('[a](x"onclick="y) ![q" onerror="z](a.png)');
  assert.doesNotMatch(html, /"onclick=|" onerror=/);
});
