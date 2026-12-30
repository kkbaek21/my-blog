---
title: 오늘 배운 것: localStorage
date: 2026-12-31
description: 브라우저에 메모를 남겨 두면 다음에 와도 테마가 그대로다
tags: 배움, 웹
---

오늘의 주제는 localStorage다. 이 블로그에서 라이트 모드를 고르고 창을 닫아도, 다시 열면 라이트 모드가 그대로 나온다. 고른 테마를 브라우저가 기억하기 때문이다.

## 브라우저에 남기는 메모

페이지를 새로 열면 JavaScript의 변수는 모두 처음 상태로 돌아간다. 계속 남겨야 할 값은 따로 적어 두어야 하는데, 그 자리가 localStorage다. 이름과 값을 짝지어 저장한다.

| 하는 일 | 코드 |
| --- | --- |
| 저장하기 | `localStorage.setItem('theme', 'light')` |
| 꺼내기 | `localStorage.getItem('theme')` |
| 지우기 | `localStorage.removeItem('theme')` |

저장한 적이 없는 이름을 꺼내면 `null`이 나온다.

## 테마를 기억하는 순서

버튼을 누르면 고른 테마를 저장한다. 아래는 `theme.js`에서 핵심만 줄여 옮긴 것이다.

```js
const theme = isDark() ? 'light' : 'dark';
root.dataset.theme = theme;
localStorage.setItem('theme', theme);
```

다음에 페이지가 열리면 저장된 값을 꺼내 다시 적용한다.

```js
const saved = localStorage.getItem('theme');
if (saved === 'dark' || saved === 'light') {
  root.dataset.theme = saved;
}
```

이 코드는 `<head>`에서 CSS보다 먼저 실행된다. 화면이 그려진 다음에 테마를 바꾸면 검은 화면이 잠깐 보였다가 밝아질 수 있어서다.

## 알아 둘 점

- 값은 글자로만 저장된다. 숫자 `1`을 넣어도 꺼내면 글자 `'1'`이다.
- 같은 브라우저, 같은 사이트 주소에서만 꺼낼 수 있다. 휴대폰에서 고른 테마가 PC로 따라오지는 않는다.
- 브라우저 설정에 따라 저장이 막힐 수 있다. 그래서 실제 코드는 `try`와 `catch`로 감싸, 저장하지 못해도 버튼은 움직이게 했다.
- 페이지에서 실행되는 JavaScript라면 모두 읽을 수 있으므로, 비밀번호 같은 값은 넣지 않는다.

어떤 색을 보여줄지는 [CSS 변수](css-variables.md)가 정하고, 어떤 테마를 골랐는지는 localStorage가 기억한다.

## 한 줄 정리

**변수는 페이지를 닫으면 사라지고, localStorage는 다음에 올 때까지 남는다.**
