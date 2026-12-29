---
title: 오늘 배운 것
date: 2026-12-29
description: 블로그를 만들면서 정리한 HTML, CSS, JavaScript의 역할
tags: 배움, 웹
---

오늘은 클로드 코드로 이 블로그를 만들었다. 프레임워크 없이 HTML, CSS, JavaScript만 썼는데, 덕분에 셋이 각각 무슨 일을 하는지 구분할 수 있었다.

| 이름 | 역할 | 이 블로그에서 하는 일 |
| --- | --- | --- |
| HTML | 내용과 구조 | 제목, 본문, 링크 |
| CSS | 모양 | 글자 크기, 색, 여백 |
| JavaScript | 동작 | 다크 모드 버튼 |

## HTML: 내용과 구조

HTML은 화면에 무엇이 있는지를 적는다. 어떤 글자가 제목이고 어떤 글자가 본문인지 태그로 표시한다.

```html
<h1>오늘 배운 것</h1>
<p>오늘은 이 블로그를 만들었다.</p>
```

## CSS: 모양

CSS는 그 내용이 어떻게 보일지를 정한다. 화면이 넓을 때만 글자를 키우는 것도 CSS가 한다.

```css
html {
  font-size: 17px;
}

@media (min-width: 640px) {
  html {
    font-size: 18px;
  }
}
```

이 블로그가 휴대폰과 PC에서 모두 읽기 편한 것은 이런 규칙 덕분이다.

## JavaScript: 동작

JavaScript는 사용자가 무언가를 했을 때 반응한다. 다크 모드 버튼을 누르면 JavaScript가 테마 이름을 바꾸고, CSS가 그 이름에 맞는 색을 보여준다.

```js
button.addEventListener('click', () => {
  document.documentElement.dataset.theme = 'dark';
});
```

실제 코드는 여기에 라이트 모드로 되돌리기와 선택 저장하기가 더 들어 있다.

JavaScript는 브라우저 밖에서도 쓰인다. 내가 쓴 마크다운 파일을 HTML로 바꾸는 `build.js`도 JavaScript이고, Node.js로 실행한다.

## 한 줄 정리

**HTML은 내용, CSS는 모양, JavaScript는 동작**을 맡는다.
