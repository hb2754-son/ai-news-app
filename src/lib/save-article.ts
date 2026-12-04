import { NotionConfigError } from "./notion-api";
import { buildProperties, type ArticleToSave } from "./notion-page";

export type SaveStore = {
  /** 저장되지 않았고 진행 중이 아닌 기사만 선점해 돌려준다. */
  claim(id: number): Promise<ArticleToSave | null>;
  findPageId(id: number): Promise<string | null>;
  markSaved(id: number, pageId: string): Promise<void>;
  release(id: number): Promise<void>;
};

export type SaveResult = { status: "saved" | "already-saved" | "not-configured" | "error" };

type Deps = {
  articles: SaveStore;
  createPage: (properties: ReturnType<typeof buildProperties>) => Promise<string>;
};

const MARK_ATTEMPTS = 3;

export async function saveArticle(id: number, { articles, createPage }: Deps): Promise<SaveResult> {
  const article = await articles.claim(id);
  if (!article) {
    return { status: (await articles.findPageId(id)) ? "already-saved" : "error" };
  }

  let pageId: string;
  try {
    pageId = await createPage(buildProperties(article));
  } catch (error) {
    console.error(`노션 저장 실패: 기사 ${id}`, error);
    // 응답만 늦었을 수 있으면 선점을 두어 바로 다시 만들지 않게 한다.
    if (!(error instanceof Error && error.name === "TimeoutError")) await articles.release(id);
    return { status: error instanceof NotionConfigError ? "not-configured" : "error" };
  }

  for (let attempt = 1; ; attempt++) {
    try {
      await articles.markSaved(id, pageId);
      return { status: "saved" };
    } catch (error) {
      if (attempt < MARK_ATTEMPTS) continue;
      // 노션에는 이미 행이 있으므로 선점을 풀지 않는다.
      console.error(`저장 기록 실패: 기사 ${id}, 노션 페이지 ${pageId}`, error);
      return { status: "error" };
    }
  }
}
