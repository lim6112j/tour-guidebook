# 여행화첩 (AI Travel Scroll)

AI가 여행 정보를 조사하고, 클릭 가능한 애니메이션 화첩으로 보여주는 웹서비스입니다.

## 주요 기능

- 게스트 모드: Google 설정 없이 “여행 만들기”로 바로 사용 및 브라우저 쿠키 기반 저장
- 선택적 Google 로그인 및 사용자별 여행 저장
- OpenRouter 웹검색 기반 여행 조사와 구조화된 일정 생성
- OpenRouter 이미지 생성으로 만든 16:9 수채풍 장면
- SVG/CSS로 낙엽·연기·물결 등 일부 요소만 애니메이션
- 실제 이미지 검색 결과와 연구 출처를 보여주는 핫스팟
- 장면 전환, 키보드/스와이프, 목차, 버전 기록
- 전체/개별 장면 재생성 및 이전 버전 복원
- 저장된 화첩은 AI 호출 없이 재열람
- 실패 시 지수 백오프 재시도, 연구·장면 체크포인트 재사용
- SSRF·용량·MIME·매직 바이트를 검증하는 안전한 이미지 다운로드
- 삭제한 여행의 에셋을 durable 정리 큐로 제거

## 기술 스택

- Next.js App Router, React, TypeScript, Tailwind CSS
- Auth.js Google OAuth
- PostgreSQL, Drizzle ORM
- OpenRouter Text/Image/Vision API
- Brave Search Image API
- S3 호환 객체 저장소
- Vitest, Testing Library, Playwright

## 로컬 실행

### 1. 의존성 설치

```bash
npm install
```

### 2. 테스트 DB 실행

```bash
docker compose -p travel-test -f docker-compose.test.yml up -d
```

### 3. 환경 변수 설정

`.env.example`을 `.env.local`로 복사한 뒤 값을 입력합니다. `AUTH_GOOGLE_ID`와 `AUTH_GOOGLE_SECRET`은 비워두어도 게스트 모드로 사용할 수 있습니다.

```bash
cp .env.example .env.local
```

로컬에서는 Worker와 웹 서버가 에셋을 공유할 수 있도록 `ASSET_STORE=local`과 `ASSET_DIR=.data/assets`를 사용합니다. 프로덕션에서는 `S3_BUCKET`과 객체 저장소 자격증명이 필요합니다.

### 4. 마이그레이션

```bash
npm run db:generate
npm run dev
```

개발 서버는 기본적으로 `localhost:3002`에서 실행됩니다. `.env.local`의 `DATABASE_URL`은 개발 DB(`travel_dev`)를 사용하고, 자동화 테스트는 별도 테스트 DB(`travel_test`)만 사용합니다.

### 5. Worker 실행

웹 서버와 별도 터미널에서 실행합니다.

```bash
npm run worker
```

Worker는 queued/retry_wait 작업을 claim하고, 오래된 running 작업을 회수하며, 에셋 정리 큐도 처리합니다.

## 검증

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

E2E는 프로덕션 빌드를 띄워 데스크톱·모바일·핫스팟·소유권 404를 검증합니다.

## 배포 시 필요한 설정

- `DATABASE_URL`
- `AUTH_SECRET`, `NEXTAUTH_URL`
- Google 로그인을 사용할 경우 `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` 및 Google Cloud Console 리디렉션 URI 등록
- `OPENROUTER_API_KEY`, `OPENROUTER_TEXT_MODEL`, `OPENROUTER_IMAGE_MODEL`, `OPENROUTER_VISION_MODEL`
- `BRAVE_SEARCH_API_KEY` (선택: 없으면 실제 검색 이미지 대신 장소 설명과 연구 출처를 표시)
- `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`

프로덕션에서는 메모리 저장소를 자동으로 사용하지 않습니다. 명시적으로 `ASSET_STORE=memory`를 설정한 개발/테스트 환경에서만 사용할 수 있습니다.

## 참고 문서

- 설계: `docs/superpowers/specs/2026-12-04-ai-travel-scroll-design.md`
- 구현 계획: `docs/superpowers/plans/2026-12-04-ai-travel-scroll.md`
