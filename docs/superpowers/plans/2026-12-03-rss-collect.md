# 뉴스 가져오기 (RSS 수집) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "뉴스 가져오기" 버튼으로 TechCrunch AI와 The Verge AI의 최근 24시간 기사를 `articles`에 저장한다.

**Architecture:** 버튼 → 서버 액션(접근 검사) → `collectNews`(DB를 모르는 조립 로직) → `feeds.ts`(읽기)와 `article-store.ts`(저장). 조립 로직에 저장소를 주입해 DB 없이 테스트한다.

**Tech Stack:** Next.js 16.4.6 (cacheComponents), Drizzle + Neon HTTP, rss-parser, `node:test` + tsx (새 의존성 없음)

**Spec:** `docs/superpowers/specs/2026-12-03-rss-collect-design.md`

## Global Constraints

- 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 가이드를 읽는다.
- 서버 액션은 실행 전에 `requireAllowedUser()`를 호출한다.
- 수집 범위는 발행일 기준 최근 24시간, 소스당 제한 시간 10초.
- 모든 기사는 "기타"로 저장한다. Claude는 호출하지 않는다.
- 소스 이름은 `TechCrunch`, `The Verge`.
- 문구: 버튼 "뉴스 가져오기", 진행 중 "수집 중…", 결과 "N건 추가, M건 건너뜀" (+ 실패 소스).
- 커밋은 사용자가 요청했거나 실행 방식 선택 때 허락한 경우에만 한다.

## Review Focus

- 200 응답이지만 RSS가 아닌 본문(차단 페이지) → 그 소스만 실패 (Task 2)
- 발행일이 없거나 해석할 수 없는 항목 → 제외, 나머지는 유지 (Task 2)
- 기사 한 건의 저장 오류 → 나머지는 저장, 실패 건수 표시 (Task 3)
- 최근 24시간 기사가 0건 → 오류 없이 "0건 추가, 0건 건너뜀" (Task 3)
- 두 소스가 모두 실패 → 두 이름이 모두 표시되고 예외는 나지 않음 (Task 3)

---

### Task 1: 스키마 변경과 대시보드 대체 표시

**Files:**
- Modify: `src/db/schema.ts` (`articles`)
- Modify: `src/lib/dashboard.ts`

**Interfaces:**
- Produces: `articles.titleKo`, `articles.summaryKo`는 NULL 허용. `articles.originalSummary: text("original_summary")` NULL 허용.
- `DashboardData.articles[].title`, `.summary`는 계속 `string`.

- [ ] **Step 1:** `schema.ts`에서 두 컬럼의 `.notNull()`을 제거하고 `originalSummary`를 추가한다.
- [ ] **Step 2:** `dashboard.ts`의 select를 바꾼다. `title`은 `sql<string>` `coalesce(titleKo, originalTitle)`, `summary`는 `coalesce(summaryKo, originalSummary, '')`.
- [ ] **Step 3:** `npm run db:push` 실행. 변경이 컬럼 추가 1건과 NOT NULL 해제 2건을 넘거나 데이터 삭제를 묻는다면 중단하고 사용자에게 알린다.
- [ ] **Step 4:** DB의 `information_schema.columns`에서 `articles`를 조회한다. Expected: `title_ko`, `summary_ko`, `original_summary`가 모두 `is_nullable = YES`.
- [ ] **Step 5:** `npm run typecheck` → 오류 없음.
- [ ] **Step 6:** Commit `feat: 번역 전 기사를 저장할 수 있게 스키마 변경`

### Task 2: RSS 읽기

**Files:**
- Create: `src/lib/feeds.ts`
- Test: `src/lib/feeds.test.ts`
- Modify: `package.json` (`"test": "tsx --test src/lib/*.test.ts"`)

**Interfaces:**
- Produces:
  - `type Source = { name: "TechCrunch" | "The Verge"; feedUrl: string }`
  - `const SOURCES: Source[]` (URL은 설계 문서의 값)
  - `type FeedArticle = { source: Source["name"]; url: string; originalTitle: string; originalSummary: string | null; publishedAt: Date }`
  - `parseFeed(xml: string, source: Source["name"], now: Date): Promise<FeedArticle[]>`
  - `fetchFeed(source: Source, now: Date): Promise<FeedArticle[]>` (실패 시 throw)

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const NOW = new Date("2026-12-03T12:00:00Z");
const item = (title: string, link: string, date: string, desc = "") =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate><description>${desc}</description></item>`;
const rss = (...items: string[]) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.join("")}</channel></rss>`;

test("최근 24시간 항목만 남긴다", async () => {
  const out = await parseFeed(rss(
    item("new", "https://a.com/1", "Thu, 03 Dec 2026 11:00:00 GMT", "<p>hello</p>"),
    item("edge", "https://a.com/2", "Wed, 02 Dec 2026 12:00:00 GMT"),
    item("old", "https://a.com/3", "Wed, 02 Dec 2026 11:59:59 GMT"),
  ), "TechCrunch", NOW);
  assert.deepEqual(out.map((a) => a.originalTitle), ["new", "edge"]);
  assert.equal(out[0].originalSummary, "hello");
  assert.equal(out[1].originalSummary, null);
  assert.equal(out[0].source, "TechCrunch");
});

test("제목·링크·발행일이 없거나 날짜가 잘못된 항목은 제외한다", async () => {
  const d = "Thu, 03 Dec 2026 11:00:00 GMT";
  const out = await parseFeed(rss(
    item("", "https://a.com/1", d),
    item("no link", "", d),
    item("no date", "https://a.com/2", ""),
    item("bad date", "https://a.com/3", "yesterday"),
    item("ok", "https://a.com/4", d),
  ), "The Verge", NOW);
  assert.deepEqual(out.map((a) => a.originalTitle), ["ok"]);
});

test("RSS가 아닌 본문은 오류", async () => {
  await assert.rejects(parseFeed("<html><body>blocked</body></html>", "TechCrunch", NOW));
});
```

- [ ] **Step 2:** `npm test` → FAIL (모듈 없음)
- [ ] **Step 3:** 구현. `fetch`(헤더 `user-agent: news-reader/1.0`, `signal: AbortSignal.timeout(10_000)`, `cache: "no-store"`)로 받고 `!res.ok`면 throw, 본문은 `new Parser().parseString`. `parseURL`은 쓰지 않는다(TechCrunch 403). 요약은 `contentSnippet`(없으면 `summary`)을 trim 후 500자로 자른다. `server-only`는 import하지 않는다(테스트에서 로드해야 함).
- [ ] **Step 4:** `npm test` → PASS
- [ ] **Step 5:** `fetchFeed`를 두 소스에 실제로 한 번 호출하는 임시 스크립트를 scratchpad에 두고 실행한다. Expected: 두 소스 모두 예외 없이 배열 반환, 링크가 `https://`로 시작.
- [ ] **Step 6:** Commit `feat: RSS 읽기와 24시간 필터`

### Task 3: 수집 조립과 저장

**Files:**
- Create: `src/lib/collect.ts` (DB import 없음)
- Create: `src/lib/article-store.ts` (`import "server-only"`, DB 접근)
- Test: `src/lib/collect.test.ts`

**Interfaces:**
- Consumes: `SOURCES`, `Source`, `FeedArticle`, `fetchFeed` (Task 2)
- Produces:
  - `type ArticleStore = { ensureOtherCategory(): Promise<number>; insert(article: FeedArticle, categoryId: number): Promise<boolean> }` — `false`는 URL 중복
  - `type CollectResult = { added: number; skipped: number; failed: number; failedSources: string[] }`
  - `collectNews(store: ArticleStore, fetchSource?: (s: Source, now: Date) => Promise<FeedArticle[]>, now?: Date): Promise<CollectResult>` (기본값 `fetchFeed`, `new Date()`)
  - `const articleStore: ArticleStore` (`article-store.ts`)

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
const art = (url: string): FeedArticle => ({
  source: "TechCrunch", url, originalTitle: url, originalSummary: null, publishedAt: new Date(),
});
function memoryStore(failUrl?: string) {
  const urls = new Set<string>();
  return {
    urls,
    ensureOtherCategory: async () => 7,
    insert: async (a: FeedArticle, categoryId: number) => {
      assert.equal(categoryId, 7);
      if (a.url === failUrl) throw new Error("db");
      if (urls.has(a.url)) return false;
      urls.add(a.url);
      return true;
    },
  };
}

test("두 번 실행하면 두 번째는 모두 건너뛴다", async () => {
  const store = memoryStore();
  const feed = async (s: Source) => [art(`https://a.com/${s.name}`)];
  assert.deepEqual(await collectNews(store, feed), { added: 2, skipped: 0, failed: 0, failedSources: [] });
  assert.deepEqual(await collectNews(store, feed), { added: 0, skipped: 2, failed: 0, failedSources: [] });
});

test("한 소스가 실패해도 나머지는 저장한다", async () => {
  const out = await collectNews(memoryStore(), async (s) => {
    if (s.name === "TechCrunch") throw new Error("403");
    return [art("https://a.com/v")];
  });
  assert.deepEqual(out, { added: 1, skipped: 0, failed: 0, failedSources: ["TechCrunch"] });
});

test("기사 한 건이 실패해도 나머지는 저장한다", async () => {
  const store = memoryStore("https://a.com/bad");
  const out = await collectNews(store, async (s) =>
    s.name === "TechCrunch" ? [art("https://a.com/bad"), art("https://a.com/ok")] : []);
  assert.deepEqual(out, { added: 1, skipped: 0, failed: 1, failedSources: [] });
});

test("기사가 없으면 0건", async () => {
  assert.deepEqual(await collectNews(memoryStore(), async () => []),
    { added: 0, skipped: 0, failed: 0, failedSources: [] });
});

test("모두 실패해도 예외 없이 두 소스를 알린다", async () => {
  const out = await collectNews(memoryStore(), async () => { throw new Error("down"); });
  assert.deepEqual(out.failedSources, ["TechCrunch", "The Verge"]);
});
```

- [ ] **Step 2:** `npm test` → FAIL
- [ ] **Step 3:** `collectNews` 구현. 소스 읽기는 `Promise.allSettled`로 동시에, 저장은 한 건씩 try/catch. 오류는 `console.error`로 남긴다.
- [ ] **Step 4:** `articleStore` 구현.
  - `ensureOtherCategory`: `{ name: "기타", isOther: true, sortOrder: 99 }`를 `onConflictDoNothing()`으로 넣은 뒤 `isOther = true` 행의 id를 반환. 행이 없으면 throw.
  - `insert`: `titleKo`·`summaryKo`는 null, `onConflictDoNothing({ target: articles.url }).returning({ id: articles.id })`의 결과 유무를 반환.
- [ ] **Step 5:** `npm test` → PASS, `npm run typecheck` → 오류 없음
- [ ] **Step 6:** Commit `feat: 기사 수집과 중복 없는 저장`

### Task 4: 서버 액션, 버튼, 문서

**Files:**
- Create: `src/app/actions.ts`
- Create: `src/components/collect-button.tsx`
- Modify: `src/app/page.tsx` (제목 영역 오른쪽에 마지막 수집 시간과 버튼)
- Modify: `prd.md` §5, §6.2, §13

**Interfaces:**
- Consumes: `collectNews`, `CollectResult`, `articleStore`, `requireAllowedUser`
- Produces: `collectNewsAction(): Promise<CollectResult>`, `<CollectButton />` (props 없음)

- [ ] **Step 1:** `07-mutating-data.md`를 읽는다. `actions.ts`는 `"use server"`, 순서는 `requireAllowedUser()` → `collectNews(articleStore)` → `refresh()`(`next/cache`) → 결과 반환.
- [ ] **Step 2:** `CollectButton` 구현 (client, `useTransition`).
  - 진행 중: "수집 중…", `disabled`
  - 결과: `N건 추가, M건 건너뜀`, `failed > 0`이면 `, K건 실패`, 실패 소스가 있으면 ` · 실패 소스: TechCrunch, The Verge` 형식. `aria-live="polite"`
  - 액션이 throw하면 "뉴스를 가져오지 못했습니다."
  - 스타일은 `ui.md`의 파란색(`blue-600`), 높이 `h-11`
- [ ] **Step 3:** `page.tsx`에 배치한다.
- [ ] **Step 4:** `prd.md`의 "소스당 최신 10건"을 "발행일 기준 최근 24시간"으로 고친다. §13의 "소스당 건수" 미정 항목과 §11의 건수 완화 문구도 맞춘다. §8에 `original_summary`를 추가하고 `title_ko`, `summary_ko`를 NULL 가능으로 바꾼다.
- [ ] **Step 5:** `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` → 모두 성공
- [ ] **Step 6:** `npm run dev`에서 로그인해 버튼을 두 번 누른다(로그인은 사용자가 한다). Expected: 첫 번째는 카드 생성, 두 번째는 "0건 추가"(그 사이 새 기사가 없을 때).
- [ ] **Step 7:** Commit `feat: 뉴스 가져오기 버튼`
