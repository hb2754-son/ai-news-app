import assert from "node:assert/strict";
import { test } from "node:test";
import { buildProperties, optionName } from "./notion-page";

const base = {
  title: "제목",
  summary: "요약",
  category: "모델/연구",
  url: "https://a.test/1",
  publishedAt: new Date("2026-12-01T00:00:00Z"),
};

test("'AI 뉴스 북마크'의 5개 속성을 채운다", () => {
  assert.deepEqual(buildProperties(base), {
    제목: { title: [{ text: { content: "제목" } }] },
    요약: { rich_text: [{ text: { content: "요약" } }] },
    카테고리: { select: { name: "모델/연구" } },
    출처: { url: "https://a.test/1" },
    날짜: { date: { start: "2026-12-01T00:00:00.000Z" } },
  });
});

test("발행일이 없으면 날짜를 넣지 않는다", () => {
  assert.equal("날짜" in buildProperties({ ...base, publishedAt: null }), false);
});

test("제목과 요약은 2000자로 자른다", () => {
  const long = "가".repeat(2500);
  const out = JSON.stringify(buildProperties({ ...base, title: long, summary: long }));
  assert.equal(out.match(/가/g)?.length, 4000);
});

test("선택지 이름의 쉼표를 바꾼다", () => {
  assert.equal(optionName("투자, 인수"), "투자· 인수");
});
