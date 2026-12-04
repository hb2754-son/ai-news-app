# 뉴스 Notion 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **변경:** A안(호스팅 MCP + OAuth)은 폐기하고 REST API 방식으로 구현했다. 설계 문서의 "변경" 절을 따른다.

**Goal:** 뉴스 카드의 "뉴스 저장" 버튼으로 기사를 노션 "AI 뉴스" 데이터베이스에 저장하고 "저장됨"으로 표시한다.

**Architecture:** 서버가 Notion 호스팅 MCP의 클라이언트다. 순수 로직(토큰 갱신, 속성 변환, 저장 흐름)은 저장소·게이트웨이를 주입받아 테스트하고, DB와 MCP를 만지는 파일은 얇게 둔다(`collect.ts` / `article-store.ts` 방식).

**Tech Stack:** Next.js 16.4.6 (cacheComponents), `@modelcontextprotocol/sdk` 1.32.2, Drizzle + Neon HTTP, node:test + tsx

**Spec:** `docs/superpowers/specs/2026-12-04-notion-save-design.md` (UI는 `ui.md`)

## Global Constraints

- 모든 서버 액션·라우트 핸들러는 먼저 `requireAllowedUser()`를 호출한다.
- 토큰·client 정보·원본 오류 내용은 클라이언트에 보내지 않는다.
- `notion_page_id`는 저장 성공 후에만 기록한다.
- 테스트는 `src/lib/*.test.ts`에만 둔다(`npm test`의 glob). 테스트가 import하는 모듈은 `server-only`·`@/db`를 import하지 않는다.
- 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 가이드를 읽는다.
- `npm run db:push`와 실제 노션에 쓰는 확인은 실행 전에 사용자에게 알리고 승인받는다.
- 커밋은 사용자가 요청할 때만 한다.
- 문구: "뉴스 저장", "저장 중…", "저장됨", "노션을 먼저 연결해 주세요", "노션 연결", "다시 연결", "연결됨", "연결 안 됨"

## Review Focus

- 버튼을 두 번 누르거나 두 탭에서 동시에 저장 → 노션 행은 1개 (Task 4)
- 요약이 2000자를 넘음, 번역 전 기사, 발행일 없음 → 저장이 실패하지 않음 (Task 3)
- 카테고리 이름에 `'`나 `,`가 있음 → 데이터베이스 생성이 깨지지 않음 (Task 3)
- 토큰 만료 직전에 두 요청이 동시에 옴 → 갱신은 1번 (Task 1)
- 노션에서 "AI 뉴스" DB를 삭제함 → 오류를 알리고 다음 저장에서 새로 만듦 (Task 4)

---

### Task 1: 스키마와 토큰 갱신

**Files:**
- Modify: `src/db/schema.ts`
- Create: `src/lib/notion-token.ts`, `src/lib/notion-store.ts`
- Test: `src/lib/notion-token.test.ts`

**Interfaces:**
- Produces:
  - `notionAuth`: `id serial`, `accessToken text` NULL 허용, `refreshToken text`, `expiresAt timestamptz`, `clientInfo jsonb`, `pending jsonb`, `dataSourceId text`, `lockedAt timestamptz`. `databaseId` 제거. 한 행(`id = 1`)만 사용.
  - `articles.notionSavingAt timestamptz` (`notion_saving_at`)
  - `type Tokens = { accessToken: string; refreshToken: string | null; expiresAt: Date | null }`
  - `type Pending = { clientInfo: OAuthClientInformationMixed; codeVerifier: string; state: string }`
  - `type NotionAuthState = { accessToken: string | null; refreshToken: string | null; expiresAt: Date | null; clientInfo: OAuthClientInformationMixed | null; pending: Pending | null; dataSourceId: string | null }`
  - `type NotionStore = { read(): Promise<NotionAuthState | null>; savePending(p: Pending): Promise<void>; saveConnection(clientInfo: OAuthClientInformationMixed, tokens: Tokens): Promise<void>; saveTokens(tokens: Tokens): Promise<void>; clearTokens(): Promise<void>; setDataSourceId(id: string | null): Promise<void>; tryLock(): Promise<boolean>; unlock(): Promise<void> }`
  - `class NotConnectedError extends Error`
  - `getAccessToken(store: NotionStore, refresh: (clientInfo: OAuthClientInformationMixed, refreshToken: string) => Promise<Tokens>, now?: () => number, wait?: (ms: number) => Promise<void>): Promise<string>`
  - `notionStore: NotionStore` (`notion-store.ts`)

- [ ] **Step 1: 실패하는 테스트 작성.** 메모리 `NotionStore`(`tryLock`은 이미 잠겼으면 false)를 쓴다.

```ts
test("연결 정보가 없으면 NotConnectedError");            // read() === null, refresh 호출 0
test("만료까지 5분 넘게 남으면 그대로 쓴다");             // "old", refresh 호출 0
test("만료 5분 이내면 갱신하고 새 refresh token을 저장한다"); // "new", store refreshToken === "r2"
test("동시에 두 번 호출해도 갱신은 한 번");               // Promise.all → ["new","new"], refresh 호출 1
test("invalid_grant면 토큰을 지우고 NotConnectedError");  // refresh가 new InvalidGrantError("x") → accessToken null
test("일시 오류는 토큰을 유지한 채 던진다");              // refresh가 Error → accessToken "old"
```

`InvalidGrantError`는 `@modelcontextprotocol/sdk/server/auth/errors.js`.

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3: `getAccessToken` 구현.** 잠금을 얻은 뒤 `read()`를 다시 해서 이미 갱신됐는지 확인한다. 잠금을 못 얻으면 500ms 간격으로 최대 20번 다시 읽고, 그래도 안 되면 일반 `Error`. `finally`에서 `unlock()`.
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5: 스키마와 `notion-store.ts` 작성.** `tryLock`은 `locked_at IS NULL OR locked_at < now() - interval '30 seconds'` 조건의 UPDATE 한 번(`returning`으로 성공 판단). 행이 없으면 `savePending`이 upsert로 만든다. `saveConnection`은 `pending`을 비운다.
- [ ] **Step 6:** `npm run typecheck` → PASS. 사용자 승인 후 `npm run db:push` → 성공. 데이터 손실 경고(`database_id` 삭제)가 나오면 `notion_auth`가 비어 있는지 확인하고 사용자에게 알린다.

---

### Task 2: 노션 연결 (OAuth)와 설정 화면

**Files:**
- Create: `src/lib/notion-oauth.ts`, `src/app/api/notion/connect/route.ts`, `src/app/api/notion/callback/route.ts`, `src/app/settings/page.tsx`
- Modify: `src/components/auth-gate.tsx` (헤더에 "설정" 링크)

**Interfaces:**
- Consumes: `notionStore`, `Tokens`, `getAccessToken` (Task 1)
- Produces:
  - `startConnect(): Promise<URL>`, `finishConnect(params: URLSearchParams): Promise<void>`
  - `notionAccessToken(): Promise<string>` (= `getAccessToken(notionStore, refresh)`)

- [ ] **Step 1: `notion-oauth.ts`.** SDK `client/auth.js`의 `discoverOAuthServerInfo`, `registerClient`, `startAuthorization`, `exchangeAuthorization`, `refreshAuthorization`을 쓴다.
  - redirect URI: `${APP_URL}/api/notion/callback`. 연결 시작마다 `token_endpoint_auth_method: "none"`으로 새 클라이언트를 등록해 `pending`에만 저장한다.
  - `state`는 `crypto.randomUUID()`. 승인 URL에 `prompt=consent` 추가. `resource`는 `resourceMetadata.resource`를 승인·교환·갱신 모두에 보낸다.
  - `finishConnect`: `pending` 없음, `state` 불일치, `code` 없음, `iss`가 있는데 metadata `issuer`와 다름 → 던진다.
  - `expiresAt = now + expires_in`초. 갱신 응답에 refresh token이 없으면 기존 값 유지.
- [ ] **Step 2: 라우트 핸들러.** 둘 다 `GET`, 첫 줄 `await requireAllowedUser()`. connect → 승인 URL로 redirect. callback → 성공 `/settings`, 실패 `console.error` 후 `/settings?error=1`.
- [ ] **Step 3: 설정 화면과 헤더 링크.** `ui.md` "설정 화면" 절. 페이지는 `AuthGate`로 감싸고 상태 조회와 `await searchParams`는 그 안의 async 컴포넌트에서 한다. "연결됨" 기준은 `accessToken != null`. 버튼은 `<a href="/api/notion/connect">`(`Link` 아님, prefetch 방지). 오류 문구: "노션에 연결하지 못했습니다. 다시 시도해 주세요."
- [ ] **Step 4:** `npm run typecheck`, `npm run lint`, `npm run build` → PASS
- [ ] **Step 5: 실제 연결.** `npm run dev` → `/settings` → "노션 연결" → 승인(사용자가 직접) → "연결됨". `http://localhost` redirect가 거절되면 멈추고 사용자에게 알린다.
- [ ] **Step 6: 실제 도구 형식 확인.** 임시 스크립트로 `listTools()`를 호출해 `notion-create-database`, `notion-create-pages`, `notion-fetch`, `notion-update-data-source`의 이름과 `inputSchema`를 확인한다. Task 3·4의 가정과 다르면 계획을 고치고 알린다. 스크립트는 확인 후 삭제하고, 토큰을 출력하지 않는다.

---

### Task 3: 노션 속성 변환과 MCP 게이트웨이

**Files:**
- Create: `src/lib/notion-page.ts`, `src/lib/notion-mcp.ts`
- Test: `src/lib/notion-page.test.ts`

**Interfaces:**
- Consumes: `notionAccessToken` (Task 2)
- Produces:
  - `type ArticleToSave = { title: string; summary: string; category: string; source: string; url: string; publishedAt: Date | null }`
  - `buildProperties(a: ArticleToSave, savedAt: Date): Record<string, string | number>`
  - `optionName(name: string): string`, `databaseSchema(categories: string[], sources: string[]): string`
  - `parseDataSourceId(text: string): string`, `parsePageId(text: string): string`
  - `class DataSourceMissingError extends Error`
  - `type NotionGateway = { createDatabase(categories: string[]): Promise<string>; ensureCategoryOption(dataSourceId: string, name: string): Promise<void>; createPage(dataSourceId: string, properties: Record<string, string | number>): Promise<string> }`
  - `notionGateway: NotionGateway` (`notion-mcp.ts`)

- [ ] **Step 1: 실패하는 테스트 작성.**

```ts
const base = { title: "제목", summary: "요약", category: "모델/연구", source: "TechCrunch",
  url: "https://a.test/1", publishedAt: new Date("2026-12-01T00:00:00Z") };
const savedAt = new Date("2026-12-04T00:00:00Z");

test("prd의 7개 속성을 채운다", () => {
  assert.deepEqual(buildProperties(base, savedAt), {
    "제목": "제목", "요약": "요약", "카테고리": "모델/연구", "출처": "TechCrunch",
    "원문 링크": "https://a.test/1",
    "date:발행일:start": "2026-12-01T00:00:00.000Z", "date:발행일:is_datetime": 1,
    "date:저장일:start": "2026-12-04T00:00:00.000Z", "date:저장일:is_datetime": 1,
  });
});
test("발행일이 없으면 발행일 키를 넣지 않는다");   // "date:발행일:start" in result === false
test("요약은 2000자로 자른다");                    // 2500자 → length 2000
test("선택지 이름의 쉼표를 바꾼다", () => assert.equal(optionName("투자, 인수"), "투자· 인수"));
test("작은따옴표는 DDL에서 두 번 쓴다");           // databaseSchema(["it's"], ["TechCrunch"])에 "'it''s'" 포함
test("data source id를 읽는다");                   // '<data-source url="collection://abc-123">' → "abc-123"
test("page id를 읽는다");                          // '{"pages":[{"id":"p1","url":"u"}]}' → "p1"
test("id가 없는 응답은 던진다");                   // 두 parse 함수 모두 assert.throws
```

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3: `notion-page.ts` 구현.** DDL: `CREATE TABLE ("제목" TITLE, "요약" RICH_TEXT, "카테고리" SELECT(...), "출처" SELECT(...), "원문 링크" URL, "발행일" DATE, "저장일" DATE)`. `buildProperties`의 카테고리·출처는 `optionName`을 거친다.
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5: `notion-mcp.ts` 구현.** `Client` + `StreamableHTTPClientTransport(new URL(process.env.NOTION_MCP_URL!), { requestInit: { headers: { Authorization: `Bearer ${token}` } } })`. 호출마다 연결하고 `finally`에서 닫는다. `callTool` timeout 20초, `isError`면 던진다.
  - `createDatabase`: `{ title: "AI 뉴스", schema }`, `parent` 없음. 출처 선택지는 `feeds.ts`의 `SOURCES` 이름.
  - `createPage`: `{ parent: { type: "data_source_id", data_source_id }, pages: [{ properties }], allow_async: false }`. 부모를 찾지 못한 오류는 `DataSourceMissingError`.
  - `ensureCategoryOption`: `notion-fetch`로 `collection://<id>`의 선택지를 읽고, 없을 때만 `notion-update-data-source`로 **기존 선택지를 모두 유지한 채** 추가한다. 인자·응답 형식은 Task 2 Step 6에서 확인한 것을 따른다.
- [ ] **Step 6:** `npm run typecheck` → PASS

---

### Task 4: 저장 흐름, 서버 액션, 카드 버튼

**Files:**
- Create: `src/lib/save-article.ts`, `src/components/save-button.tsx`
- Modify: `src/lib/article-store.ts`, `src/app/actions.ts`, `src/lib/dashboard.ts`, `src/components/news-board.tsx`, `prd.md` §6.3 (버튼 이름 "Notion 저장" → "뉴스 저장")
- Test: `src/lib/save-article.test.ts`

**Interfaces:**
- Consumes: `NotionStore`, `NotConnectedError` (Task 1), `NotionGateway`, `ArticleToSave`, `buildProperties`, `DataSourceMissingError` (Task 3)
- Produces:
  - `type SaveStore = { claim(id: number): Promise<ArticleToSave | null>; findPageId(id: number): Promise<string | null>; markSaved(id: number, pageId: string): Promise<void>; release(id: number): Promise<void>; listCategoryNames(): Promise<string[]> }`
  - `type SaveResult = { status: "saved" | "already-saved" | "not-connected" | "error" }`
  - `saveArticle(id: number, deps: { articles: SaveStore; notion: NotionStore; gateway: NotionGateway; now?: () => Date }): Promise<SaveResult>`
  - `saveArticleAction(articleId: number): Promise<SaveResult>`
  - 대시보드 기사에 `saved: boolean` 추가 (page ID는 보내지 않는다)

- [ ] **Step 1: 실패하는 테스트 작성.** 메모리 `SaveStore`(claim은 저장됐거나 진행 중이면 null), `NotionStore`, 호출을 세는 가짜 gateway.

```ts
test("저장에 성공하면 page id를 기록한다");              // "saved", pageId "p1"
test("첫 저장에서만 데이터베이스를 만든다");             // 두 기사 저장 → createDatabase 1회, dataSourceId "ds1"
test("저장된 기사는 다시 저장하지 않는다");              // "already-saved", createPage 0회
test("동시에 두 번 저장해도 노션 행은 하나");            // Promise.all → createPage 1회
test("실패하면 기록하지 않고 다시 시도할 수 있다");      // createPage throw → "error", pageId null, 재시도 "saved"
test("연결이 없으면 not-connected");                      // read() accessToken null → gateway 호출 0
test("토큰이 거절되면 not-connected");                    // createPage throws NotConnectedError
test("데이터베이스가 없어졌으면 id를 지운다");           // DataSourceMissingError → "error", dataSourceId null
test("DB 기록이 실패하면 재시도한다");                    // markSaved가 두 번 throw 후 성공 → "saved", createPage 1회
```

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3: `saveArticle` 구현.** 순서: 연결 확인 → `claim`(null이면 `findPageId`로 `already-saved`/`error`) → data source가 없으면 `tryLock` 후 다시 읽고 생성(잠금 실패는 `error`) → `ensureCategoryOption(ds, optionName(category))` → `createPage` → `markSaved`(최대 3회). `createPage` 전 실패와 `createPage` 실패는 `release`. 생성 후 기록이 끝내 실패하면 page ID를 `console.error`로 남기고 `release`하지 않는다(60초 뒤 만료).
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5: DB·액션 연결.** `article-store.ts`에 `SaveStore` 구현을 추가한다. `claim`은 `notion_page_id IS NULL AND (notion_saving_at IS NULL OR notion_saving_at < now() - interval '60 seconds')` 조건의 UPDATE 한 번이며, 제목·요약은 `dashboard.ts`와 같은 coalesce를 쓴다. `saveArticleAction`: `requireAllowedUser` → `articleId`가 양의 정수인지 확인 → `saveArticle` → `refresh()`.
- [ ] **Step 6: 카드 UI.** `ui.md` "뉴스 저장" 절과 버튼 스타일 표를 따른다. `<button>`을 `<a>` 안에 넣지 않는다: 카드(`li` 안의 `relative` 컨테이너)에 테두리·hover를 두고, 원문 링크의 `after:absolute after:inset-0`으로 카드 전체를 클릭 영역으로 만들고, 버튼은 `relative z-10`. `save-button.tsx`는 `useTransition`을 쓰고(`collect-button.tsx` 방식) props는 `{ articleId: number; saved: boolean }`. 오류 문구 "저장하지 못했습니다.", 미연결이면 "노션을 먼저 연결해 주세요" + `/settings` 링크.
- [ ] **Step 7:** `npm test`, `npm run typecheck`, `npm run lint`, `npm run build` → 모두 PASS
- [ ] **Step 8: 실제 확인** (사용자 승인 후, 실제 노션에 씀).
  - 첫 저장 → "AI 뉴스" DB와 행 생성, 7개 속성 채워짐, 버튼 "저장됨"
  - 새로고침해도 "저장됨", 두 번째 기사는 같은 DB에 추가
  - 버튼 클릭은 원문을 열지 않고, 카드의 다른 곳은 원문을 연다
  - 선택지에 없는 카테고리의 기사를 저장해도 성공
