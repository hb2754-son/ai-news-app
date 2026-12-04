# 뉴스 Notion 저장 설계

상태: 승인됨 (2026-12-04) — **B안으로 변경**

## 변경 (아래 A안 내용을 대체한다)
- 이유: 사용자의 `NOTION_API_TOKEN`, `NOTION_DATABASE_ID`를 쓴다. 호스팅 MCP는 이 토큰을 거절한다(403 `restricted_resource`, 확인함).
- 저장: 서버가 노션 REST API `POST /v1/pages`로 기존 데이터베이스 "AI 뉴스 북마크"에 행을 추가한다. 데이터베이스 구조는 바꾸지 않는다.
- 속성: 제목(title), 요약(rich_text), 카테고리(select), 출처(url, 기사 원문 링크), 날짜(date, 발행일)
- 제거: OAuth, 설정 화면, 토큰 갱신, 데이터베이스 생성. `notion_auth` 테이블은 쓰지 않고 남겨 둔다.
- 유지: 선점을 통한 중복 방지, 성공 시에만 `notion_page_id` 기록, 카드 버튼과 "저장됨".
- 결과: `saved` / `already-saved` / `not-configured` / `error`

## 목적
마음에 드는 기사를 노션 데이터베이스에 쌓아 두고, 필요할 때 노션에서 검색·필터로 꺼내 본다 (prd.md §2, §6.5).

## 목표 / 비목표
- 목표: 설정 화면에서 노션 연결, 카드의 "뉴스 저장" 버튼, 저장 후 "저장됨" 표시
- 비목표: 노션 → 앱 동기화, 저장 취소, 연결 해제 버튼, 기존 노션 데이터베이스 선택, 일괄 저장
- 실패: 같은 기사 중복 저장, 앱과 노션의 카테고리 값 불일치, 저장에 실패했는데 "저장됨" 표시, 토큰이 브라우저에 노출

## 접근 방법
- **A (선택):** 앱 서버가 MCP 클라이언트로 Notion 호스팅 MCP에 직접 연결(OAuth). prd.md와 일치한다. 작업량이 크고 최대 180일마다 재연결이 필요하다.
- B (탈락): REST API + 내부 통합 토큰. 훨씬 단순하지만 MCP를 쓰지 않아 prd.md와 어긋난다.
- Claude Code에 등록한 노션 MCP는 앱이 쓸 수 없다.

## 설계

### 연결 (OAuth)
- `@modelcontextprotocol/sdk`의 OAuth 함수를 쓰고 값은 DB에 저장한다(갱신 선점을 직접 제어하기 위해). PKCE, 동적 클라이언트 등록을 쓴다.
- `GET /api/notion/connect` → 노션 승인 화면으로 이동. `GET /api/notion/callback` → state 확인 후 토큰 교환 → `/settings`로 이동. 두 경로 모두 `requireAllowedUser()`를 먼저 호출한다.
- redirect URI는 `${APP_URL}/api/notion/callback`.
- 진행 중인 연결의 값(클라이언트 등록 정보, code verifier, state)은 따로 저장하고, 성공했을 때만 기존 연결을 교체한다. 중간에 그만둬도 기존 연결은 유지된다.

### 토큰 갱신
- 액세스 토큰은 만료 5분 전부터 갱신한다. 갱신 토큰은 갱신할 때마다 바뀌므로 새 값을 저장한다.
- 갱신은 DB의 조건부 UPDATE로 선점해 한 번에 하나만 실행한다.
- `invalid_grant`면 토큰을 지우고 재연결을 안내한다. 일시 오류는 토큰을 지우지 않는다.

### 데이터베이스 생성
- 첫 저장 때 상위 페이지 없이 "AI 뉴스"(개인 페이지)를 만들고 data source ID를 저장한다. 사용자가 노션에서 옮겨도 ID로 계속 저장한다.
- 속성: 제목(TITLE), 요약(RICH_TEXT), 카테고리(SELECT), 출처(SELECT), 원문 링크(URL), 발행일(DATE), 저장일(DATE)
- 재연결해도 ID는 유지한다. 저장 시 노션이 데이터베이스를 찾지 못하면 ID를 지우고 오류를 알린다. 다음 저장에서 새로 만든다.
- 동시에 두 번 만들지 않도록 선점한다.

### 저장
- 서버 액션 `saveArticleAction(articleId)`: `requireAllowedUser()` → 선점 → 노션 행 추가 → 성공 시에만 `notion_page_id` 기록 → `refresh()`
- 선점: `notion_page_id IS NULL`이고 진행 중이 아닌 행만 `notion_saving_at`을 채운다. 실패하면 비운다. 60초가 지난 선점은 무시한다.
- 저장 값은 화면에 보이는 값이다. 번역 전 기사는 영문 제목·요약을 저장한다. 발행일이 없으면 비운다.
- 새 카테고리가 노션 선택지에 없으면 선택지를 추가한 뒤 저장한다. 노션에 이미 저장된 값은 바꾸지 않는다.
- 결과: `saved` / `already-saved` / `not-connected` / `error`. 토큰과 원본 오류 내용은 클라이언트에 보내지 않는다.

### 화면
- `ui.md`를 따른다. 카드의 저장 버튼은 원문 링크(`<a>`) 바깥에 둔다.
- `/settings`: 연결 상태와 "노션 연결"/"다시 연결" 버튼. 헤더에 "설정" 링크.

### 스키마
- `notion_auth`: 한 행만 사용. `access_token` NULL 허용, `client_info`, `pending`(진행 중 연결), `data_source_id`, `locked_at` 추가. 쓰지 않는 `database_id`는 제거한다.
- `articles`: `notion_saving_at` 추가.
- `npm run db:push`는 실제 DB를 바꾸므로 실행 전에 사용자에게 확인한다.

## 제약
- 비밀값은 서버에서만 사용한다. 토큰은 DB에 그대로 저장한다(개인용, DB 접근은 본인만).
- `cacheComponents`가 켜져 있으므로 요청 시점 데이터는 `Suspense` 안에서 읽는다.
- 저장 한 건은 `maxDuration` 60초 안에 끝나야 한다.

## 남는 위험
- 노션에 행이 생긴 직후 DB 기록이 실패하면(또는 응답이 시간 초과되면) 다시 눌러 중복이 생길 수 있다. DB 기록은 재시도하고, 실패하면 page ID를 로그에 남긴다.
- 앱이 접속했을 때의 도구 이름·입력 형식, `http://localhost` redirect 허용, 없는 SELECT 선택지의 처리 방식은 문서로 확인되지 않았다. 첫 연결 후 `listTools()`로 확인한다.

## 구현자 재량 (설계자 판단)
- 파일·함수 이름, 오류 문구, 로그 형식
- `prd.md`의 버튼 이름 "Notion 저장"은 "뉴스 저장"으로 맞춘다.
