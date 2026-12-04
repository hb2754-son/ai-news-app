import assert from "node:assert/strict";
import { test } from "node:test";
import { NotionConfigError } from "./notion-api";
import { saveArticle, type SaveStore } from "./save-article";

const article = {
  title: "제목",
  summary: "요약",
  category: "기타",
  url: "https://a.test/1",
  publishedAt: null,
};

function setup(create: () => string = () => "p1", markFailures = 0) {
  const pages = new Map<number, string>();
  const claimed = new Set<number>();
  const calls = { pages: 0 };
  const articles: SaveStore = {
    claim: async (id) => {
      if (pages.has(id) || claimed.has(id)) return null;
      claimed.add(id);
      return article;
    },
    findPageId: async (id) => pages.get(id) ?? null,
    markSaved: async (id, pageId) => {
      if (markFailures-- > 0) throw new Error("db");
      pages.set(id, pageId);
      claimed.delete(id);
    },
    release: async (id) => {
      claimed.delete(id);
    },
  };
  const createPage = async () => {
    calls.pages += 1;
    await new Promise((resolve) => setImmediate(resolve));
    return create();
  };
  return { save: (id = 1) => saveArticle(id, { articles, createPage }), calls, pages };
}

const failing = (error: Error) => () => {
  throw error;
};

test("저장에 성공하면 page id를 기록한다", async () => {
  const t = setup();
  assert.deepEqual(await t.save(), { status: "saved" });
  assert.equal(t.pages.get(1), "p1");
});

test("저장된 기사는 다시 저장하지 않는다", async () => {
  const t = setup();
  await t.save();
  assert.deepEqual(await t.save(), { status: "already-saved" });
  assert.equal(t.calls.pages, 1);
});

test("동시에 두 번 저장해도 노션 행은 하나", async () => {
  const t = setup();
  await Promise.all([t.save(), t.save()]);
  assert.equal(t.calls.pages, 1);
});

test("실패하면 기록하지 않고 다시 시도할 수 있다", async () => {
  let broken = true;
  const t = setup(() => {
    if (broken) throw new Error("notion");
    return "p1";
  });
  assert.deepEqual(await t.save(), { status: "error" });
  assert.equal(t.pages.has(1), false);
  broken = false;
  assert.deepEqual(await t.save(), { status: "saved" });
});

test("설정 오류는 not-configured", async () => {
  const t = setup(failing(new NotionConfigError("401")));
  assert.deepEqual(await t.save(), { status: "not-configured" });
});

test("응답 시간 초과는 만들어졌을 수 있으므로 선점을 풀지 않는다", async () => {
  const t = setup(failing(new DOMException("timeout", "TimeoutError")));
  assert.deepEqual(await t.save(), { status: "error" });
  await t.save();
  assert.equal(t.calls.pages, 1);
});

test("DB 기록이 실패하면 재시도한다", async () => {
  const t = setup(undefined, 2);
  assert.deepEqual(await t.save(), { status: "saved" });
  assert.equal(t.calls.pages, 1);
});

test("DB 기록이 끝내 실패하면 바로 다시 만들지 않는다", async () => {
  const t = setup(undefined, 99);
  assert.deepEqual(await t.save(), { status: "error" });
  await t.save();
  assert.equal(t.calls.pages, 1);
});
