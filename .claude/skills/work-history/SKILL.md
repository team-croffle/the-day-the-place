---
name: work-history
description: >-
  채팅 없이는 코드만으로 알 수 없는 결정, 바뀐 계약, 버린 시도, 아직 끝나지
  않은 일을 .ai/history에 남긴다. Use when finishing work that had a non-obvious
  decision or an unfinished follow-up.
---

# 작업 이력

`.ai/history/`는 사용자가 보는 노트가 아니다. 에이전트가 다음 작업에서 현황을 알게 하려고 핵심만 남긴다.

- 경로: `.ai/history/YYYY-MM-DD/<짧은-슬러그>.md` (날짜 폴더 하나에 그날의 핵심, 주제당 파일 하나)
- 날짜는 폴더 이름이 가진다. 파일 이름에 날짜를 다시 넣지 않는다. (`2026-09-16/map-pan-pins.md`)
- 폴더가 없으면 만든다.
- 남긴다: 채팅 없이는 코드만으로 알 수 없는 결정, 바뀐 계약, 실패해서 버린 시도, 아직 끝나지 않은 일.
- 남기지 않는다: 커밋했다는 한 줄, 어떤 파일을 고쳤다는 목록, 커밋 메시지와 같은 말의 반복.

작업 이력은 `.note/`에 쓰지 않는다. `.note/`는 사용자가 꺼내 볼 체크리스트다.
