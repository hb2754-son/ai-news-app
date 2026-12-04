import assert from "node:assert/strict";
import { test } from "node:test";
import { filterByKeyword } from "./search";

const items = [
  { title: "OpenAI, 새 모델 공개", summary: "추론 성능을 높였다." },
  { title: "구글 투자 발표", summary: "데이터센터에 대규모 자금을 투입한다." },
  { title: "EU 규제안", summary: "openai 등 모델 기업이 대상이다." },
];
const titles = (query: string) => filterByKeyword(items, query).map((i) => i.title);

test("제목이나 요약에 검색어가 있는 항목을 원래 순서로 남긴다", () => {
  assert.deepEqual(titles("모델"), ["OpenAI, 새 모델 공개", "EU 규제안"]);
  assert.deepEqual(titles("데이터센터"), ["구글 투자 발표"]);
});

test("대소문자를 구분하지 않는다", () => {
  assert.deepEqual(titles("OPENAI"), ["OpenAI, 새 모델 공개", "EU 규제안"]);
});

test("단어가 여러 개면 제목과 요약을 통틀어 모두 있어야 한다", () => {
  assert.deepEqual(titles("openai  추론"), ["OpenAI, 새 모델 공개"]);
  assert.deepEqual(titles("openai 데이터센터"), []);
});

test("검색어가 비었거나 공백뿐이면 전부 남긴다", () => {
  assert.equal(titles("").length, 3);
  assert.equal(titles("   ").length, 3);
});

test("자모가 분리된(NFD) 검색어도 찾는다", () => {
  assert.deepEqual(titles("규제안".normalize("NFD")), ["EU 규제안"]);
});
