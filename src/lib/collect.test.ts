import assert from "node:assert/strict";
import { test } from "node:test";
import { collectNews } from "./collect";
import type { FeedArticle, Source } from "./feeds";

const art = (url: string): FeedArticle => ({
  source: "TechCrunch",
  url,
  originalTitle: url,
  originalSummary: null,
  publishedAt: new Date(),
});

// DB 대신 쓰는 메모리 저장소. URL이 겹치면 false.
function memoryStore(failUrl?: string) {
  const urls = new Set<string>();
  return {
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
  const out = await collectNews(memoryStore("https://a.com/bad"), async (s) =>
    s.name === "TechCrunch" ? [art("https://a.com/bad"), art("https://a.com/ok")] : [],
  );
  assert.deepEqual(out, { added: 1, skipped: 0, failed: 1, failedSources: [] });
});

test("기사가 없으면 0건", async () => {
  assert.deepEqual(await collectNews(memoryStore(), async () => []), {
    added: 0,
    skipped: 0,
    failed: 0,
    failedSources: [],
  });
});

test("모두 실패해도 예외 없이 두 소스를 알린다", async () => {
  const out = await collectNews(memoryStore(), async () => {
    throw new Error("down");
  });
  assert.deepEqual(out.failedSources, ["TechCrunch", "The Verge"]);
});
