---
name: library-docs
description: >-
  패키지를 install하면 같은 작업에서 내부 로드맵과 README에 이름, 용도 한 줄,
  어느 패키지인지 적는다. Use when adding, installing, or upgrading a dependency.
---

# 라이브러리 문서화

코드를 짜다 패키지를 **install**하면, 그 라이브러리가 무엇인지를 같은 작업에서 문서에 적는다.

- `.ai/ROADMAP.md`: 어느 버전·어느 모듈에서 왜 쓰는지 (내부 개발용)
- 루트 `README.md`: 스택·의존성 목록에 공개용으로 적는다. 패키지 전용이면 해당 패키지 README(`server/`, `web/`, `collector/`)에도 적는다

패키지 이름, 용도 한 줄, 어느 패키지(`web` / `server` / `collector`)인지만 적어도 된다. lockfile만 바꾸고 문서를 빼먹지 않는다.
