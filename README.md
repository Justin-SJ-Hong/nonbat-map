# 논밭지도

전국의 농지 정보를 살펴보기 위한 Nuxt 4 프로젝트입니다.

## 개발

```sh
pnpm install
pnpm dev
```

## 프로젝트 구조

- `app/app.vue`는 공통 헤더와 페이지 영역을 렌더링합니다.
- `app/pages/`는 파일 기반 라우팅에 사용합니다.
- `app/components/`는 테마 선택기 등 재사용 컴포넌트를 담습니다.
- `app/assets/scss/main.scss`는 Nuxt 설정에서 불러오는 전역 스타일입니다. SCSS 파일은 이 디렉터리에서 관리합니다.
- `server/`는 서버 전용 코드와 Drizzle 스키마, 마이그레이션을 담습니다.
- `public/`은 브라우저에서 직접 접근하는 정적 파일을 담습니다.
- `test/unit/`, `test/nuxt/`, `test/e2e/`는 각각 단위, Nuxt 런타임, 브라우저 테스트를 담습니다.

[Nuxt 4 디렉터리 구조](https://nuxt.com/docs/4.x/directory-structure)

## 검사 및 빌드

```sh
pnpm lint
pnpm typecheck
pnpm test --run
pnpm exec playwright install chromium
pnpm test:e2e
pnpm build
```

`pnpm preview`로 프로덕션 빌드를 로컬에서 확인할 수 있습니다.

## 농지 검색과 운영 데이터

홈에서 지역과 최대 예산(만 원), 지목을 선택하면 `/search`로 이동합니다. 검색, 페이지 이동, 상세 조회는 자바스크립트를 끈 브라우저에서도 동작합니다. DB 연결이 없는 개발 환경은 2026년 12월 2일 기준의 고정 예시를 사용합니다. DB 연결 후에는 DB의 진행 중인 공고만 표시하며, 자료가 없으면 빈 목록을 표시합니다.

### 환경 설정

프로젝트 루트의 `.env.example`를 참고해 로컬 `.env` 또는 Vercel의 환경별 설정에 값을 등록합니다.

- `NUXT_DATABASE_URL`은 앱에서 사용할 PostgreSQL 연결 문자열입니다. Neon에서는 Connect 화면의 Connection pooling을 켠 URL을 사용합니다.
- `DATABASE_URL_UNPOOLED`에는 같은 Neon 브랜치·DB의 직접 연결 URL을 등록합니다. Drizzle 마이그레이션과 Studio가 이 값을 우선 사용합니다. Neon에서 복사한 SSL 설정을 포함해 저장하고, 개발·Preview·Production은 각 브랜치의 연결 정보를 사용합니다.
- `DATA_GO_KR_SERVICE_KEY`는 공공데이터포털의 일반 인증키(Decoding)입니다. [온비드 공고목록](https://www.data.go.kr/data/15157216/openapi.do), [공고별 물건정보](https://www.data.go.kr/data/15157220/openapi.do), [국토부 토지 실거래](https://www.data.go.kr/data/15126466/openapi.do)에 대한 활용 권한이 필요합니다.
- `CRON_SECRET`은 수집 요청용 비밀값입니다. Vercel Cron과 수동 요청 모두 `Authorization: Bearer <CRON_SECRET>`을 사용합니다.

### 수집 작업

| 경로 또는 명령 | 동작 |
| --- | --- |
| `GET /api/sync/onbid` | 매시 정각. 향후 14일간 개찰 예정인 국유재산 부동산 매각 공고의 물건 정보를 조회합니다. 전국의 전·답·과수원 중 진행 중인 회차를 검색에 표시합니다. 면적 미확인 건은 단가 계산에서 제외합니다. |
| `GET /api/sync/trades` | 매시 15분. 마지막 수집이 오래된 시군구 6곳씩 이번 달과 직전 두 달을 조회합니다. 모든 조회와 적재가 성공하면 해당 지역의 완료 시각을 저장합니다. 실패한 묶음은 다음 실행에 재시도합니다. |
| `node scripts/import-population.mjs 파일경로.csv` | [행안부 성별·연령별 주민등록 인구수](https://www.data.go.kr/data/15099158/fileData.do) 월간 CSV에서 시군구별 총인구를 적재합니다. 전체 파일을 사용하며 기준월·지역이 같으면 갱신합니다. |

수집 결과는 `sync_runs`에 기록합니다. 소스별 트랜잭션과 잠금을 사용해 동시 실행 및 부분 반영을 방지합니다. 국유재산의 귀속 경위는 제공 원천에서 확인되지 않습니다. 지도는 예시 모드에서 배치 예시, DB 모드에서 시군구 일대를 표시합니다. 정확한 위치는 상세의 공고 원문에서 확인합니다.

Vercel의 프로젝트 루트는 `nuxt.config.ts`와 `vercel.json`이 있는 폴더입니다. Preview와 Production에 각각 DB를 연결하고 마이그레이션을 실행한 뒤 수집 결과와 공고 원문을 대조합니다.

마감 시각이 지나면 화면을 열어 둔 상태에서도 입찰 상태가 바뀝니다. 상세 화면은 표시 중일 때 시간당 DB를 다시 조회하고, 한 시간 이상 지난 뒤 탭으로 돌아오면 결과를 재조회합니다. 자바스크립트를 끈 브라우저는 새로고침 때 반영됩니다. 낙찰·유찰·취소는 온비드가 제공한 상태 코드로 표시하고, 마감 이후에도 결과가 미확정인 저장 공고는 시간당 재조회합니다. 확정된 공고는 마지막 확인 이후 24시간이 지나면 정정 여부를 재확인합니다. 신규 발견 목록에서 빠진 공고의 결과를 추정해 덮어쓰지 않습니다. 원천에서 사라진 공고는 마지막 확인 시각을 유지합니다.

`vercel.json`의 스케줄 변경은 Vercel Production 배포 이후 적용됩니다.

## 전국 지역 선택

지역 선택은 전국, 시도 전체, 개별 시군구를 지원합니다. 검색 조건은 URL에 저장되며 자바스크립트를 꺼도 동일하게 제출됩니다. 도시 아래 일반구가 있는 경우 도시 전체 선택은 하위 구를 함께 검색합니다.

지역 코드 출처는 [행정안전부 법정동 전체자료](https://code.go.kr/stdcode/regCodeL.do)이며 2026년 12월 3일에 내려받은 현존 자료를 `shared/data/regions.json`으로 보관합니다. 주소 매칭은 공식 시군구명과 시도 약칭·과거 명칭을 사용합니다. 검색 지역 확대 후에도 공고 수집의 재산유형은 국유재산 매각입니다.

전국 실거래 수집은 한 번에 6개 시군구를 처리하며 `trade_sync_targets`에서 완료 시각을 관리합니다. 따라서 모든 지역의 최초 수집과 재갱신은 여러 번의 실행으로 나뉩니다. 지역별 공고·거래 사례가 없으면 빈 결과를 표시합니다.
