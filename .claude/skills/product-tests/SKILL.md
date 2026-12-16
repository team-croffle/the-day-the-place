---
name: product-tests
description: >-
  제품 규칙이 깨지는지만 단위 테스트한다. 지도에 넣을 유형, 좌표 없음 제외,
  Tour 실패를 빈 배열로 바꾸지 않기를 두고, DTO·API 키·JSON 언래핑은 두지
  않는다. Use when adding or changing tests, or when a product rule can break.
---

# 테스트

제품 규칙이 깨지는지만 **핵심으로 단위 테스트**한다. spec은 그 계약이 있는 파일 옆에 둔다.

두는 것 예: 지도에 넣을 유형(박물관·기념관·전시관·역사관광지, 미술관 제외), 좌표 없음 제외, Tour 실패를 빈 배열로 바꾸지 않기.

두지 않는 것 예: DTO 범위, API 키 없음, JSON 언래핑, 어댑터 HTTP 조립처럼 위 계약과 겹치거나 설정에 가까운 것.
