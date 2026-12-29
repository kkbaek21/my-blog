# my-blog

마크다운 파일을 읽어 정적 블로그 웹사이트로 변환하는 프로젝트.

## 핵심 원칙

- HTML, CSS, JavaScript만 사용한다. 프레임워크(React, Vue, Tailwind 등)와 npm 패키지를 추가하지 않는다.
- 변환은 Node.js 내장 모듈만 쓰는 `build.js`가 맡는다. 결과물은 서버 없이 호스팅할 수 있는 정적 파일이다.
- 디자인은 깔끔하고 읽기 좋게. 장식보다 본문 가독성이 먼저다.
- 모든 화면은 다크 모드와 모바일을 지원한다.

## 구조

```
posts/          글 원본 (.md)
templates/      HTML 템플릿 (index.html, post.html)
assets/         style.css, theme.js, images/
lib/            markdown.js(마크다운 → HTML), front-matter.js(글 정보 읽기)
build.js        posts/를 읽어 dist/를 생성. 블로그 이름과 소개는 맨 위 SITE에 있다
test/           변환기, 빌드, 위험 명령 차단 테스트
.github/        GitHub Pages 배포 워크플로
.claude/        Claude Code 설정. git과 테스트는 자동 허용, 되돌리기 어려운 git 명령은 확인, rm -rf와 강제 푸시 등은 거부.
                hooks/block-dangerous.js가 거부 규칙으로 못 막는 형태(curl … | bash 등)를 막는다
dist/           빌드 결과. 직접 수정하지 않고 git에도 올리지 않는다
```

## 명령어

```
node build.js     # 사이트 생성
node --test       # 테스트 실행
```

결과는 `dist/index.html`을 브라우저로 열어 확인한다. `file://`로도 열리도록 링크와 자산은 상대 경로로 쓴다.

## 배포

`main`에 push하면 `.github/workflows/deploy.yml`이 테스트와 빌드를 거쳐 GitHub Pages(https://kkbaek21.github.io/my-blog/)에 배포한다. 테스트나 빌드가 실패하면 배포하지 않는다.

## 글 형식

파일 이름은 영문 소문자와 하이픈으로 쓰고, 그대로 URL이 된다. `posts/first-post.md` → `dist/posts/first-post.html`

```markdown
---
title: 첫 번째 글
date: 2026-01-15
description: 목록에 보일 한 줄 요약
tags: 일상, 개발
draft: false
category: 인문사전
order: 1
---

본문
```

- `title`과 `date`(YYYY-MM-DD)는 필수. 없으면 파일 이름을 알리고 빌드를 실패시킨다.
- `draft: true`인 글은 빌드에서 제외한다.
- 목록은 최신 날짜순으로 정렬한다.
- `category`와 `order`는 선택. `category`가 있는 글은 최신 글 목록 대신 목록 아래의 분류 묶음에 `order` 순서로 나온다.
- 이미지는 `assets/images/`에 두고 `../assets/images/파일명`으로, 다른 글은 `other-post.md`로 연결한다(빌드 때 `.html`로 바뀐다).

## 변환 규칙

- 지원 문법: 제목, 문단, 굵게, 기울임, 취소선, 링크, 이미지, 목록(중첩 포함), 인용, 인라인 코드, 코드 블록, 표, 구분선.
- 본문과 front matter의 `<`, `>`, `&`, `"`는 이스케이프한다. 원본의 HTML 태그는 실행하지 않고 글자로 보여준다.
- 링크는 `http:`, `https:`, `mailto:`, 상대 경로, `#앵커`만 허용한다.
- 코드 블록 안의 내용은 마크다운으로 해석하지 않는다.
- 문법을 추가하거나 고칠 때는 테스트도 함께 추가한다.

## 디자인

- 콘셉트는 밤거리의 네온 간판이다. 검은 배경에 본문은 초록, 제목은 분홍, 링크는 하늘색을 쓴다.
- 빛 번짐(glow)은 간판, 큰 제목, 목록의 글 상자, 버튼에만 쓴다. 본문 글자에는 쓰지 않는다.
- 너비 860px부터 블로그 이름이 왼쪽 세로 간판이 되고, 1100px부터 글 날짜와 태그가 본문 오른쪽에 놓인다.
- 본문 폭은 최대 약 680px, 글자 크기 17~18px, 줄 간격 1.7 이상.
- 글꼴은 시스템 글꼴을 쓰고, 한글은 `word-break: keep-all`과 `overflow-wrap: anywhere`를 함께 적용한다.
- 색은 `style.css` 맨 위의 CSS 변수로만 정의한다. 다른 곳에 색상값을 직접 쓰지 않는다.
- 본문 글자 대비는 두 테마 모두 4.5:1 이상.

### 다크 모드

- 기본값은 시스템 설정과 관계없이 검은 배경의 다크 테마다. 라이트 테마는 전환 버튼으로 골랐을 때만 쓴다.
- 전환 버튼의 선택은 `localStorage`에 저장하고 `<html data-theme="dark|light">`로 적용한다.
- 저장된 테마는 `<head>`에서 CSS보다 먼저 적용해 화면 깜빡임을 막는다.

### 모바일

- 모바일 화면을 기본으로 작성하고 `min-width` 미디어 쿼리로 넓은 화면을 확장한다.
- 너비 360px에서 페이지 가로 스크롤이 없어야 한다. 표와 코드 블록은 자체 영역 안에서만 스크롤한다.
- 이미지는 `max-width: 100%`, 버튼 등 터치 영역은 44px 이상.

## 코드 스타일

- 시맨틱 HTML(`header`, `main`, `article`, `nav`)을 쓰고 `<html lang="ko">`를 지정한다.
- 본문은 JavaScript가 꺼져 있어도 읽을 수 있어야 한다. 브라우저 JavaScript는 테마 전환 같은 보조 기능에만 쓴다.
- 들여쓰기 2칸, `const` 우선, 파일과 CSS 클래스 이름은 kebab-case.

## 작업 완료 기준

1. `node --test`와 `node build.js`가 오류 없이 끝난다.
2. 화면을 바꿨다면 라이트/다크 모드와 360px/1280px 너비에서 확인한다.
3. 구조나 명령어가 바뀌면 이 파일도 갱신한다.
