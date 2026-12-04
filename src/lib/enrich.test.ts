import assert from "node:assert/strict";
import { test } from "node:test";
import { enrichPending, type PendingArticle } from "./enrich";

const done = (category = "모델/연구") => ({ titleKo: "제목", summaryKo: "요약.", category });

// DB 대신 쓰는 메모리 저장소. 저장된 기사는 미처리 목록에서 빠진다.
function memoryStore(count: number) {
  const saved = new Map<number, { categoryId: number }>();
  const all: PendingArticle[] = Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    source: "TechCrunch",
    originalTitle: `t${i + 1}`,
    originalSummary: null,
  }));
  const pending = () => all.filter((a) => !saved.has(a.id));
  return {
    saved,
    listCategories: async () => [
      { id: 1, name: "모델/연구", isOther: false },
      { id: 9, name: "기타", isOther: true },
    ],
    listPending: async (limit: number) => pending().slice(0, limit),
    countPending: async () => pending().length,
    saveEnrichment: async (id: number, value: { categoryId: number }) => {
      saved.set(id, value);
    },
  };
}

test("카테고리 이름을 id로 바꿔 저장한다", async () => {
  const store = memoryStore(1);
  const out = await enrichPending(store, async (_, names) => {
    assert.deepEqual(names, ["모델/연구", "기타"]);
    return done();
  });
  assert.deepEqual(out, { enriched: 1, enrichFailed: 0, remaining: 0 });
  assert.deepEqual(store.saved.get(1), { titleKo: "제목", summaryKo: "요약.", categoryId: 1 });
});

test("목록에 없는 카테고리는 기타로 저장한다", async () => {
  const store = memoryStore(1);
  await enrichPending(store, async () => done("없는 분류"));
  assert.equal(store.saved.get(1)?.categoryId, 9);
});

test("한 건이 실패해도 나머지는 저장하고, 다시 실행하면 재시도한다", async () => {
  const store = memoryStore(3);
  let broken = true;
  const enrich = async (a: PendingArticle) => {
    if (broken && a.id === 2) throw new Error("api");
    return done();
  };
  assert.deepEqual(await enrichPending(store, enrich), { enriched: 2, enrichFailed: 1, remaining: 1 });
  broken = false;
  assert.deepEqual(await enrichPending(store, enrich), { enriched: 1, enrichFailed: 0, remaining: 0 });
});

test("전부 실패해도 예외 없이 건수를 알린다", async () => {
  const out = await enrichPending(memoryStore(3), async () => {
    throw new Error("no key");
  });
  assert.deepEqual(out, { enriched: 0, enrichFailed: 3, remaining: 3 });
});

test("한 번에 30건까지만, 동시 5건까지만 호출한다", async () => {
  let running = 0;
  let peak = 0;
  const out = await enrichPending(memoryStore(35), async () => {
    peak = Math.max(peak, ++running);
    await new Promise((resolve) => setImmediate(resolve));
    running -= 1;
    return done();
  });
  assert.deepEqual(out, { enriched: 30, enrichFailed: 0, remaining: 5 });
  assert.equal(peak, 5);
});

test("시간 예산을 넘기면 새 호출을 시작하지 않는다", async () => {
  let time = 0;
  const out = await enrichPending(
    memoryStore(10),
    async () => {
      time = 31_000;
      return done();
    },
    () => time,
  );
  assert.deepEqual(out, { enriched: 5, enrichFailed: 0, remaining: 5 });
});

test("대상이 없으면 호출하지 않는다", async () => {
  const out = await enrichPending(memoryStore(0), async () => assert.fail("호출됨"));
  assert.deepEqual(out, { enriched: 0, enrichFailed: 0, remaining: 0 });
});
