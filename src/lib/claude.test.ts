import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { enrichArticle, type EnrichInput } from "./claude";

const ok = { titleKo: "제목", summaryKo: "요약.", category: "기타" };
const names = ["모델/연구", "기타"];
const article: EnrichInput = {
  source: "TechCrunch",
  originalTitle: "New model",
  originalSummary: "A summary",
};

// Claude 대신 정해진 응답을 돌려주고 요청을 기록한다.
function fakeClient(response: object = {}) {
  // 요청 본문의 필드를 그대로 들여다보려고 SDK 타입을 쓴다.
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client = {
    messages: {
      parse: async (params: unknown) => {
        requests.push(params as Anthropic.MessageCreateParamsNonStreaming);
        return { stop_reason: "end_turn", parsed_output: ok, ...response };
      },
    },
  } as unknown as Pick<Anthropic, "messages">;
  return { client, requests };
}

test("파싱 결과를 돌려주고 설정값을 지킨다", async () => {
  const { client, requests } = fakeClient();
  assert.deepEqual(await enrichArticle(client, "m", article, names), ok);
  assert.equal(requests[0].model, "m");
  assert.equal(requests[0].max_tokens, 4000);
  assert.equal(requests[0].output_config?.effort, "low");
  const schema = requests[0].output_config?.format?.schema as { properties: { category: { enum: string[] } } };
  assert.deepEqual(schema.properties.category.enum, names);
});

for (const stop_reason of ["refusal", "max_tokens"]) {
  test(`${stop_reason}이면 실패`, async () => {
    const { client } = fakeClient({ stop_reason });
    await assert.rejects(enrichArticle(client, "m", article, names), new RegExp(stop_reason));
  });
}

test("파싱 결과가 없으면 실패", async () => {
  const { client } = fakeClient({ parsed_output: null });
  await assert.rejects(enrichArticle(client, "m", article, names));
});

test("빈 제목이나 요약은 실패", async () => {
  for (const parsed_output of [{ ...ok, titleKo: "  " }, { ...ok, summaryKo: "" }]) {
    const { client } = fakeClient({ parsed_output });
    await assert.rejects(enrichArticle(client, "m", article, names));
  }
});

test("요약이 없어도 입력에 null이 섞이지 않는다", async () => {
  const { client, requests } = fakeClient();
  await enrichArticle(client, "m", { ...article, originalSummary: null }, names);
  const content = requests[0].messages[0].content as string;
  assert.match(content, /New model/);
  assert.doesNotMatch(content, /null/);
});
