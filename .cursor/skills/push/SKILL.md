---
name: push
description: >-
  사용자가 푸시나 PR을 명시적으로 시킬 때만 푸시한다. 푸시한 뒤 PR은 열지 않고
  PULL_REQUEST_TEMPLATE 본문을 코드 펜스의 마크다운으로 준다. Use only when the
  user asks to push or to open a pull request. Do not push after a commit on
  your own.
---

# 푸시

사용자가 시키기 전에는 푸시하지 않는다.

푸시한 뒤 PR은 열지 않는다. 답변에 `.github/PULL_REQUEST_TEMPLATE.md`의 섹션을 채운 본문을 준다. 채팅에 렌더하지 말고, 코드 펜스 안의 마크다운 원문으로 줘서 그대로 복사하게 한다. 비고가 없으면 Additional notes는 뺀다.
