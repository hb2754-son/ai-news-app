import assert from "node:assert/strict";
import { test } from "node:test";
import { createNotionPage, NotionConfigError } from "./notion-api";

const config = { token: "secret", databaseId: "db1" };
const reply = (status: number, body: object) => async () => Response.json(body, { status });

test("데이터베이스에 페이지를 만들고 id를 돌려준다", async () => {
  let sent: { url: string; init: RequestInit } | undefined;
  const id = await createNotionPage({}, config, async (url, init) => {
    sent = { url: String(url), init: init! };
    return Response.json({ id: "p1" });
  });
  assert.equal(id, "p1");
  assert.equal(sent?.url, "https://api.notion.com/v1/pages");
  assert.equal(sent?.init.method, "POST");
  assert.equal(new Headers(sent?.init.headers).get("authorization"), "Bearer secret");
  assert.deepEqual(JSON.parse(String(sent?.init.body)), {
    parent: { database_id: "db1" },
    properties: {},
  });
});

test("토큰이나 데이터베이스 ID가 없으면 호출하지 않는다", async () => {
  const never = async () => assert.fail("호출됨");
  await assert.rejects(createNotionPage({}, { ...config, token: "" }, never), NotionConfigError);
  await assert.rejects(createNotionPage({}, { ...config, databaseId: undefined }, never), NotionConfigError);
});

test("권한·대상 오류는 설정 오류로 알린다", async () => {
  for (const status of [401, 403, 404]) {
    await assert.rejects(createNotionPage({}, config, reply(status, {})), NotionConfigError);
  }
});

test("그 밖의 오류는 노션의 설명을 담아 던지고 토큰은 담지 않는다", async () => {
  await assert.rejects(
    createNotionPage({}, config, reply(400, { message: "날짜 is not a property" })),
    (error: Error) =>
      !(error instanceof NotionConfigError) &&
      error.message.includes("날짜 is not a property") &&
      !error.message.includes("secret"),
  );
});
