import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { articles, categories } from "@/db/schema";
import type { ArticleStore } from "@/lib/collect";
import type { EnrichStore } from "@/lib/enrich";
import type { SaveStore } from "@/lib/save-article";

const DEFAULT_CATEGORIES = ["모델/연구", "제품/서비스", "기업/투자", "규제/정책"];

export const articleStore: ArticleStore & EnrichStore = {
  async ensureOtherCategory() {
    // "기타"뿐일 때만 기본 항목을 만든다. 사용자가 지운 카테고리는 되살리지 않는다.
    const [custom] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.isOther, false))
      .limit(1);
    if (!custom) {
      await db
        .insert(categories)
        .values(DEFAULT_CATEGORIES.map((name, i) => ({ name, sortOrder: i + 1 })))
        .onConflictDoNothing();
    }

    await db
      .insert(categories)
      .values({ name: "기타", isOther: true, sortOrder: 99 })
      .onConflictDoNothing();
    const [other] = await db
      .select({ id: categories.id })
      .from(categories)
      .where(eq(categories.isOther, true));
    if (!other) throw new Error('"기타" 카테고리가 없습니다.');
    return other.id;
  },

  async insert(article, categoryId) {
    // 영문 원문을 먼저 저장하고, 번역·요약은 enrich 단계에서 채운다.
    const inserted = await db
      .insert(articles)
      .values({ ...article, categoryId })
      .onConflictDoNothing({ target: articles.url })
      .returning({ id: articles.id });
    return inserted.length > 0;
  },

  async listCategories() {
    return db
      .select({ id: categories.id, name: categories.name, isOther: categories.isOther })
      .from(categories)
      .orderBy(categories.sortOrder, categories.id);
  },

  async listPending(limit) {
    return db
      .select({
        id: articles.id,
        source: articles.source,
        originalTitle: articles.originalTitle,
        originalSummary: articles.originalSummary,
      })
      .from(articles)
      .where(isNull(articles.titleKo))
      .orderBy(
        desc(sql`coalesce(${articles.publishedAt}, ${articles.collectedAt})`),
        desc(articles.id),
      )
      .limit(limit);
  },

  async countPending() {
    return db.$count(articles, isNull(articles.titleKo));
  },

  async saveEnrichment(id, value) {
    // 동시에 실행돼도 이미 번역된 기사는 덮어쓰지 않는다.
    await db
      .update(articles)
      .set(value)
      .where(and(eq(articles.id, id), isNull(articles.titleKo)));
  },
};

/** 행을 완전히 지운다. 발행 24시간 안의 기사는 다음 수집 때 다시 들어올 수 있다. */
export async function deleteArticle(id: number): Promise<void> {
  try {
    await db.delete(articles).where(eq(articles.id, id));
  } catch (error) {
    console.error(`기사 삭제 실패: 기사 ${id}`, error);
    throw error; // 다시 던져야 카드가 남고 오류 문구가 표시된다.
  }
}

export const saveStore: SaveStore = {
  async claim(id) {
    // 조건부 UPDATE 한 번으로 선점해 동시 저장을 막는다.
    const claimed = await db
      .update(articles)
      .set({ notionSavingAt: sql`now()` })
      .where(
        and(
          eq(articles.id, id),
          isNull(articles.notionPageId),
          sql`(${articles.notionSavingAt} is null or ${articles.notionSavingAt} < now() - interval '60 seconds')`,
        ),
      )
      .returning({ id: articles.id });
    if (claimed.length === 0) return null;

    const [article] = await db
      .select({
        // 화면에 보이는 값(dashboard.ts)과 같게 저장한다.
        title: sql<string>`coalesce(${articles.titleKo}, ${articles.originalTitle})`,
        summary: sql<string>`coalesce(${articles.summaryKo}, ${articles.originalSummary}, '')`,
        category: categories.name,
        url: articles.url,
        publishedAt: articles.publishedAt,
      })
      .from(articles)
      .innerJoin(categories, eq(articles.categoryId, categories.id))
      .where(eq(articles.id, id));
    return article ?? null;
  },

  async findPageId(id) {
    const [found] = await db
      .select({ pageId: articles.notionPageId })
      .from(articles)
      .where(eq(articles.id, id));
    return found?.pageId ?? null;
  },

  async markSaved(id, pageId) {
    await db
      .update(articles)
      .set({ notionPageId: pageId, notionSavingAt: null })
      .where(eq(articles.id, id));
  },

  async release(id) {
    await db.update(articles).set({ notionSavingAt: null }).where(eq(articles.id, id));
  },
};
