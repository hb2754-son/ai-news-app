# AI 뉴스 수집기

해외 AI 뉴스를 RSS로 수집하고, Claude가 한국어로 번역·요약·분류한 결과를 카드로 보여 주는 개인용 웹앱입니다. 마음에 드는 기사는 버튼 한 번으로 노션 데이터베이스에 저장합니다.

## 기능

- **로그인:** Clerk 로그인 후, 허용한 이메일 계정만 접근할 수 있습니다.
- **뉴스 가져오기:** TechCrunch와 The Verge의 AI RSS에서 최근 24시간 기사를 가져옵니다. 이미 있는 기사(원문 URL 기준)는 건너뜁니다.
- **번역·요약·분류:** Claude가 한국어 제목, 요약, 카테고리를 만듭니다. 한 번에 최대 30건을 처리하며, 시간이 모자라거나 실패한 기사는 다음에 다시 시도합니다.
- **대시보드:** 카드 목록, 카테고리 필터, 페이지 이동(한 페이지 9건).
- **노션 저장:** 카드의 "뉴스 저장" 버튼을 누르면 노션 데이터베이스에 추가하고 "저장됨"으로 표시합니다. 같은 기사는 다시 저장할 수 없습니다.
- **뉴스 삭제:** 카드 오른쪽 상단의 ✕ 버튼을 누르면 DB에서 삭제합니다. 노션에 저장한 페이지는 남습니다.

아직 구현하지 않은 것: 검색, 카테고리 추가·수정·삭제. 전체 요구사항은 [`prd.md`](prd.md)를 참고하세요.

## 기술 스택

| 영역 | 사용 기술 |
|---|---|
| 프레임워크 | Next.js 16 (App Router), React 19, TypeScript |
| 스타일 | Tailwind CSS 4 |
| 로그인 | Clerk |
| 데이터베이스 | Neon (Postgres) + Drizzle ORM |
| 번역·요약·분류 | Claude API |
| 노션 저장 | Notion REST API |

## 시작하기

### 준비물

- Node.js 20.9 이상
- Clerk 애플리케이션, Neon 데이터베이스, Anthropic API 키
- 노션 내부 통합(integration)과 저장할 데이터베이스

### 1. 설치

```bash
git clone https://github.com/hb2754-son/ai-news-app.git
cd ai-news-app
npm install
```

### 2. 환경변수

프로젝트 루트에 `.env.local` 파일을 만들고 값을 채웁니다. 이 파일은 git에 올라가지 않습니다.

```bash
# Clerk
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=
CLERK_SECRET_KEY=
ALLOWED_EMAIL=you@example.com

# Neon
DATABASE_URL=

# Claude
ANTHROPIC_API_KEY=
CLAUDE_MODEL=claude-haiku-5-5

# Notion
NOTION_API_TOKEN=
NOTION_DATABASE_ID=
```

- `ALLOWED_EMAIL`: 접근을 허용할 이메일입니다. 비워 두면 아무도 들어올 수 없습니다. Clerk에서 인증된 기본 이메일과 일치해야 합니다.
- `CLAUDE_MODEL`: 생략하면 `claude-haiku-5-5`를 사용합니다.

### 3. 노션 준비

1. 노션에서 내부 통합을 만들고 토큰을 `NOTION_API_TOKEN`에 넣습니다.
2. 저장할 데이터베이스에 아래 속성을 만듭니다. **이름과 타입이 정확히 같아야 합니다.**

   | 속성 이름 | 타입 | 저장되는 값 |
   |---|---|---|
   | 제목 | 제목(Title) | 기사 제목 |
   | 요약 | 텍스트(Text) | 요약 |
   | 카테고리 | 선택(Select) | 카테고리 |
   | 출처 | URL | 원문 링크 |
   | 날짜 | 날짜(Date) | 발행일 |

3. 데이터베이스에 만든 통합을 연결합니다.
4. 데이터베이스 ID를 `NOTION_DATABASE_ID`에 넣습니다. 데이터베이스 URL에 있는 32자리 문자열입니다.

### 4. 데이터베이스 스키마 반영

```bash
npm run db:push
```

`.env.local`의 `DATABASE_URL`이 가리키는 DB를 직접 변경하므로, 출력되는 변경 내용을 확인하세요.

### 5. 실행

```bash
npm run dev
```

<http://localhost:3000>에 접속해 로그인한 뒤 "뉴스 가져오기"를 누릅니다.

## 명령어

| 명령어 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run build` | 프로덕션 빌드 |
| `npm run start` | 빌드 결과 실행 |
| `npm test` | 테스트 |
| `npm run lint` | ESLint |
| `npm run typecheck` | 타입 검사 |
| `npm run db:generate` | 스키마로 마이그레이션 생성 |
| `npm run db:push` | 스키마를 DB에 직접 반영 |

## 폴더 구조

```
src/
  app/          페이지와 서버 액션
  components/   화면 컴포넌트
  db/           Drizzle 스키마와 DB 연결
  lib/          수집, 번역·요약, 노션 저장, 인증 (테스트 포함)
docs/           설계 문서와 구현 계획
```

## 배포

Vercel 같은 Next.js 호스팅에 배포할 수 있습니다. 위의 환경변수를 배포 환경에도 설정하세요.

## 문서

- [`prd.md`](prd.md): 요구사항
- [`ui.md`](ui.md): 화면 구성·동작·스타일
