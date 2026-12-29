---
title: 이 블로그에 글 쓰는 방법
date: 2026-12-29
description: 마크다운 파일 하나를 추가하고 빌드하면 글 페이지가 만들어집니다.
tags: 안내
---

글 하나는 `posts` 폴더의 마크다운 파일 하나입니다. 새 글은 세 단계로 추가합니다.

1. `posts` 폴더에 `my-new-post.md`처럼 영문 소문자와 하이픈으로 된 파일을 만듭니다.
2. 파일 맨 위에 제목과 날짜를 적고, 그 아래에 본문을 씁니다.
3. 터미널에서 `node build.js`를 실행합니다.

## 글 정보

파일 맨 위에는 아래 내용을 적습니다. `title`과 `date`는 꼭 있어야 합니다.

```markdown
---
title: 새 글 제목
date: 2026-12-29
description: 목록에 보일 한 줄 요약
tags: 일상, 개발
draft: false
---
```

아직 공개하고 싶지 않은 글은 `draft: true`로 바꾸면 빌드에서 빠집니다.

## 이미지

이미지는 `assets/images` 폴더에 넣고 이렇게 씁니다.

```markdown
![이미지 설명](../assets/images/photo.jpg)
```

쓸 수 있는 문법은 [마크다운 문법 예시](markdown-examples.md)에서 볼 수 있습니다.
