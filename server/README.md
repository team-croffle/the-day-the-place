# @nest-vue/server

NestJS 12 + Drizzle ORM(PostgreSQL) 기반 API 서버. 로그인은 Better Auth의 이메일 세션이다.

## 실행

```bash
pnpm install                  # 리포지토리 루트에서 1회
# server/.env 를 직접 만든다 (아래 표)

pnpm --filter @nest-vue/server dev     # 개발 (tsc watch + tsc-alias watch + node --watch)
pnpm --filter @nest-vue/server build   # 프로덕션 빌드
pnpm --filter @nest-vue/server start   # 빌드 결과 실행
```

Postgres는 `docker/docker-compose.dev.yaml` 로 띄우는 것을 권장한다.

```bash
pnpm docker:dev
```

## 환경 변수

`server/.env` 를 직접 만들고 아래 값을 채운다. 예시 파일은 없다.

| 변수                         | 필수 | 기본값                                        | 설명                                                                                                                 |
| ---------------------------- | ---- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`               | O    | -                                             | `postgresql://user:pass@host:5432/db`                                                                                |
| `CLOUDFLARE_ACCOUNT_ID`      | O    | -                                             | 카탈로그 KV가 있는 Cloudflare 계정. 값이 없으면 서버가 켜지지 않는다                                                 |
| `CLOUDFLARE_KV_NAMESPACE_ID` | O    | -                                             | 카탈로그 KV 네임스페이스의 32자리 hex ID. 제목을 넣으면 서버가 켜지지 않는다. 운영과 로컬은 다른 네임스페이스를 쓴다 |
| `CLOUDFLARE_KV_API_TOKEN`    | O    | -                                             | KV를 읽고 쓰는 토큰. 커밋하지 않는다                                                                                 |
| `PORT`                       | X    | `3000`                                        | HTTP 포트                                                                                                            |
| `CORS_ORIGIN`                | X    | `*`                                           | 허용 오리진. 운영은 `https://dayplace.croffledev.kr`                                                                 |
| `DATABASE_POOL_MAX`          | X    | `10`                                          | pg 커넥션 풀 최대 크기                                                                                               |
| `NODE_ENV`                   | X    | -                                             | `development` / `production`                                                                                         |
| `TOUR_API_KEY`               | O    | -                                             | 한국관광공사 TourAPI (v0.1)                                                                                          |
| `TOUR_API_BASE_URL`          | X    | `https://apis.data.go.kr/B551011/KorService2` | TourAPI 베이스 URL                                                                                                   |
| `HERITAGE_API_BASE_URL`      | X    | -                                             | 국가유산청 API 베이스 (v0.2 상세)                                                                                    |
| `HERITAGE_API_KEY`           | X    | -                                             | 국가유산청이 키를 요구하면 추가                                                                                      |
| `CULTURE_API_KEY`            | 전시 | -                                             | 전시정보(통합). 갱신 명령이 읽고 KV에 넣는다. 화면 요청은 부르지 않는다                                              |
| `EMUSEUM_SERVICE_KEY`        | 소장 | -                                             | e뮤지엄 소장품. 박물관 상세가 요청할 때 읽는다                                                                       |
| `COLLECTOR_INGEST_SECRET`    | 수집 | -                                             | 수집 API 비밀. 비어 있으면 거절한다                                                                                  |
| `BETTER_AUTH_SECRET`         | O    | -                                             | 세션 서명 비밀. 없으면 서버가 뜨지 않는다                                                                            |
| `BETTER_AUTH_URL`            | X    | `http://localhost:3000`                       | 인증 메일 링크의 API 주소. 운영은 `https://api.dayplace.croffledev.kr`                                               |
| `RESEND_API_KEY`             | O    | -                                             | 인증·재설정 메일. 없으면 서버가 뜨지 않는다                                                                          |
| `RESEND_FROM`                | X    | `onboarding@resend.dev`                       | 보내는 주소. 도메인 인증 전에는 시험 발송만 된다                                                                     |

예시:

```dotenv
NODE_ENV=development
PORT=3000
CORS_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/nest_vue
CLOUDFLARE_ACCOUNT_ID=
CLOUDFLARE_KV_NAMESPACE_ID=
CLOUDFLARE_KV_API_TOKEN=
DATABASE_POOL_MAX=10
TOUR_API_KEY=
HERITAGE_API_BASE_URL=http://www.khs.go.kr/cha
```

## Drizzle

```bash
pnpm db:generate   # 스키마 변경 → SQL 마이그레이션 생성 (server/drizzle)
pnpm db:migrate    # 마이그레이션 적용. 서버 기동도 같은 SQL을 한 번 적용한다
pnpm db:push       # 마이그레이션 파일 없이 스키마 직접 반영 (로컬 전용)
pnpm db:studio     # Drizzle Studio
```

스키마는 `src/database/schema/` 에 두고 `src/database/schema/index.ts` 에서 재-export 한다.
`DatabaseModule` 은 전역 모듈이며 `DRIZZLE` 토큰으로 `DrizzleDb` 를 주입한다.

```ts
constructor(@Inject(DRIZZLE) private readonly db: DrizzleDb) {}
```

## 빌드 산출물 경로

`shared` 를 **소스 그대로** 참조하므로 `rootDir` 이 리포지토리 루트다.
따라서 출력이 `dist/server/src/main.js` + `dist/shared/src/*.js` 형태가 된다.
`tsc-alias` 가 `@nest-vue/shared`, `@/*` 경로 별칭을 상대 경로로 다시 써 준다.

## 카탈로그

Cloudflare KV REST API로 카탈로그를 읽는다. 화면 목록은 `catalog:places:korea`와 `catalog:exhibitions`다. 상세는 처음 열 때 `catalog:place:tour:{id}`에 넣는다.

```bash
pnpm --filter @nest-vue/server build
pnpm --filter @nest-vue/server catalog:warm
```

`catalog:warm`은 Tour 목록과 전시정보(통합)을 읽어 KV를 한 번 채우고 끝난다. 상세는 채우지 않는다. 평소에는 `catalog:worker`가 그 일을 서울 04:00에 반복한다. `pnpm dev`는 API와 함께 작업자를 켠다. 작업자는 API가 `/api/health`에 응답한 뒤에 동작한다. 전시정보(통합)이 실패하면 어제 특별전 키를 유지하고, 그 키가 없을 때만 수집 행으로 만든다. 상세는 처음 열 때 받아 60일 동안 둔다. 이미지 파일은 복사하지 않는다. 목록 키가 없으면 화면 요청이 Tour 목록을 대신 부르지 않는다. 작업자와 일회성 채우기는 로그인 모듈을 부르지 않아 인증 키와 메일 키가 없어도 켜진다. 목록 갱신은 하루 3번까지다.

## 테스트

```bash
pnpm --filter @nest-vue/server test       # 단위 (src/**/*.spec.ts)
pnpm --filter @nest-vue/server test:e2e   # e2e (test/**/*.e2e-spec.ts)
```

## API

| 메서드 | 경로                                          | 설명                                                                                      |
| ------ | --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| GET    | `/api/health`                                 | 헬스체크                                                                                  |
| GET    | `/api/places/map?swLat=&swLng=&neLat=&neLng=` | 지도 bbox. KV의 전국 장소 목록을 자른다. 실패는 `tour.items: null`                        |
| GET    | `/api/places/search`                          | 박물관·유적지 목록. KV 전국 목록을 거른다. 실패를 빈 페이지로 바꾸지 않는다               |
| GET    | `/api/places/:source/:id`                     | 장소 상세. 저장된 값이 있으면 주고, 없으면 그때 Tour를 불러 KV에 넣는다                   |
| GET    | `/api/places/:source/:id/hours`               | 저장된 상세의 이용시간만. Tour는 부르지 않는다. 상세가 없으면 `stored`는 false            |
| GET    | `/api/users?page=&size=`                      | 사용자 목록. 관리자 세션 필요                                                             |
| GET    | `/api/users/:id`                              | 단건 조회. 관리자 세션 필요                                                               |
| POST   | `/api/users`                                  | 생성. 역할은 member. 관리자 세션 필요. 관리 화면은 쓰지 않고, 계정은 회원가입으로 만든다  |
| PATCH  | `/api/users/:id`                              | 수정. 역할 변경은 관리자 세션만. 자기 역할과 마지막 관리자는 내리지 않는다                |
| DELETE | `/api/users/:id`                              | 삭제. 관리자 세션 필요. 자기 계정과 마지막 관리자는 지우지 않는다                         |
| GET    | `/api/admin/collector`                        | 수집 상태. 마지막 글 번호, 대기 글 수, 전시 수. 관리자 세션. 글 본문과 비밀은 주지 않는다 |
| GET    | `/api/favorites/summary?source=&ids=`         | 장소별 관심 수. 로그인 없이 본다. 세션이 있으면 그중 내가 관심등록한 ID도 준다            |
| GET    | `/api/favorites`                              | 내가 관심등록한 장소. 이름과 종류. 회원 세션                                              |
| PUT    | `/api/favorites`                              | 관심등록. 같은 장소면 이름과 종류만 다시 적는다. 회원 세션                                |
| DELETE | `/api/favorites/:source/:placeId`             | 관심 해제. 회원 세션                                                                      |
| GET    | `/api/exhibitions`                            | 전시 목록. KV의 특별전 목록을 읽는다. 키가 없으면 503                                     |
| GET    | `/api/exhibitions/:id`                        | 전시 한 건                                                                                |
| GET    | `/api/places/relics?q=&page=`                 | 기관을 모르는 소장품 이름 검색. 소장 기관을 같이 준다                                     |
| GET    | `/api/places/relics/:relicId/image`           | 그 검색 결과의 이미지. 원천 주소는 주지 않는다                                            |
| GET    | `/api/places/tour/:id/relics?page=&q=`        | 그 박물관의 e뮤지엄 소장품. 이름 검색과 페이지                                            |
| GET    | `/api/places/tour/:id/relics/:relicId`        | 소장품 한 점. 시대·재질                                                                   |
| GET    | `/api/places/tour/:id/relics/:relicId/image`  | 소장품 이미지. 원천 주소는 브라우저에 주지 않는다                                         |
| GET    | `/api/plans/mine`                             | 내가 저장한 계획. 회원 세션                                                               |
| GET    | `/api/plans/shared`                           | 공개 계획 목록. 로그인 없이 본다                                                          |
| GET    | `/api/plans/:id`                              | 계획 한 건. 공개는 누구나, 비공개는 만든 사람만                                           |
| GET    | `/api/plans/link/:token`                      | 링크 공개 계획. 토큰이 있을 때만                                                          |
| POST   | `/api/plans`                                  | 계획 만들기. 회원 세션. 장소 표는 만들지 않는다                                           |
| PATCH  | `/api/plans/:id`                              | 제목·날짜·공개·이동 수단 수정. 회원 세션                                                  |
| PUT    | `/api/plans/:id/stops`                        | 날짜별 장소 순서 저장. 회원 세션                                                          |
| DELETE | `/api/plans/:id`                              | 계획 삭제. 회원 세션                                                                      |
| GET    | `/api/visits`                                 | 내가 도착한 장소. 회원 세션                                                               |
| POST   | `/api/visits`                                 | 도착 인증. 회원 세션. 좌표는 저장하지 않는다                                              |
| GET    | `/api/reviews?source=&placeId=&page=`         | 장소 후기. 누구나 5개씩 읽는다                                                            |
| GET    | `/api/reviews/mine`                           | 내가 쓴 후기. 회원 세션                                                                   |
| POST   | `/api/reviews`                                | 후기 작성. 회원 세션                                                                      |
| PATCH  | `/api/reviews/:id`                            | 후기 수정. 본인만                                                                         |
| DELETE | `/api/reviews/:id`                            | 후기 삭제. 본인만                                                                         |
| GET    | `/api/collector/cursor`                       | 출처별 마지막 글 번호. 비밀 헤더 필요                                                     |
| POST   | `/api/collector/ingest`                       | 전시 JSON 저장과 종료분 삭제. 비밀 헤더 필요                                              |

커서는 `museumOr`, `museumnews` 글 번호다. 기록이 없으면 `0`이다.
