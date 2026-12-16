---
name: design-drafts
description: >-
  프론트 화면을 만들거나 고칠 때 시안 파일, 확정 경로, 룩앤필, 시안에 없는 화면,
  푸터 플레이스홀더, 여행 계획 껍데기를 따른다. Use when creating or changing
  web screens, routes, navigation, layout, cards, or copy.
---

# 디자인 시안

프론트 화면을 만들거나 바꿀 때는 `.ai/design-drafts/` 시안을 **참고**한다. 확정인 것은 내비·경로(지도·박물관·유적지·특별전)다. 칩 개수·카피·장식은 시안을 그대로 복제하지 않아도 된다.

- 로컬 전용이다. 스테이징·커밋하지 않는다.
- 없는 시안을 빈 폴더로 대신 만들지 않는다.
- 파일과 화면:

| 파일                                          | 화면             | 경로                       |
| --------------------------------------------- | ---------------- | -------------------------- |
| `root_page.png`                               | 메인             | `/`                        |
| `map_page.png`, `map_select.png`              | 지도, 마커 선택  | `/map`                     |
| `museums_page.png`, `museums_detail_page.png` | 박물관 목록·상세 | `/museums`, `/museums/:id` |
| `sites_page.png`, `sites_detail_page.png`     | 유적지 목록·상세 | `/sites`, `/sites/:id`     |
| `exhibitions_page.png`                        | 특별전 목록      | `/exhibitions`             |
| `mypage_page.png`                             | 마이페이지       | `/me`                      |

- 룩앤필(색·타이포·간격·카드)은 시안을 따른다.
- 시안에 없는 화면(로그인·회원가입, 특별전 상세)은 같은 셸·토큰으로 맞춘다. 정보구조를 새로 만들지 않는다.
- 푸터의 오디오 가이드·전문가 해설·단체 예약은 시안 플레이스홀더다. 제품 기능으로 구현하지 않는다.
- 여행 계획의 저장·장소 담기·경로 지도는 v0.6이다. 그 작업 전에는 `/plans`·`/plans/new` 껍데기만 둔다. 길찾기는 외부 앱이다.
- 공개·내부 `ROADMAP.md`의 **경로·내비**가 확정 IA와 어긋나면 로드맵을 맞춘다. 시안 세부와 다르다고 경로를 되돌리지 않는다.
