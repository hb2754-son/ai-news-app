import "server-only";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { articles, categories } from "@/db/schema";
import type { ArticleStore } from "@/lib/collect";
import type { EnrichStore } from "@/lib/enrich";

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
