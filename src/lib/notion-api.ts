// 노션 REST API 호출. 서버에서만 쓴다(토큰은 호출하는 쪽에서 넘긴다).

/** 토큰·데이터베이스 ID·통합 권한을 확인해야 하는 오류 */
export class NotionConfigError extends Error {}

export type NotionConfig = { token: string | undefined; databaseId: string | undefined };

const PAGES_URL = "https://api.notion.com/v1/pages";
// database_id를 부모로 바로 쓸 수 있는 버전
const VERSION = "2022-06-28";
const TIMEOUT_MS = 15_000;

/** 만든 페이지 ID를 돌려준다. */
export async function createNotionPage(
  properties: object,
  { token, databaseId }: NotionConfig,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  if (!token || !databaseId) {
    throw new NotionConfigError("NOTION_API_TOKEN 또는 NOTION_DATABASE_ID가 없습니다.");
  }

  const res = await fetchFn(PAGES_URL, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "notion-version": VERSION,
      "content-type": "application/json",
    },
    body: JSON.stringify({ parent: { database_id: databaseId }, properties }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };

  if (!res.ok || !body.id) {
    const message = `노션 저장 실패 ${res.status}: ${body.message ?? ""}`;
    if ([401, 403, 404].includes(res.status)) throw new NotionConfigError(message);
    throw new Error(message);
  }
  return body.id;
}
