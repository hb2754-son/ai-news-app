import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { articles, categories } from "@/db/schema";
import type { ArticleStore } from "@/lib/collect";

export const articleStore: ArticleStore = {
  async ensureOtherCategory() {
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
    // 번역·요약(titleKo, summaryKo)은 이후 단계에서 채운다.
    const inserted = await db
      .insert(articles)
      .values({ ...article, categoryId })
      .onConflictDoNothing({ target: articles.url })
      .returning({ id: articles.id });
    return inserted.length > 0;
  },
};
