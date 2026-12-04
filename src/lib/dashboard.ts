import "server-only";
import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { articles, categories } from "@/db/schema";
import { requireAllowedUser } from "@/lib/auth";

const dateTime = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "long",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export async function getDashboardData() {
  await requireAllowedUser();

  const [categoryRows, articleRows] = await Promise.all([
    db
      .select({ id: categories.id, name: categories.name })
      .from(categories)
      .orderBy(asc(categories.sortOrder), asc(categories.id)),
    db
      .select({
        id: articles.id,
        source: articles.source,
        url: articles.url,
        // 번역 전 기사는 영문 원문을 보여 준다.
        title: sql<string>`coalesce(${articles.titleKo}, ${articles.originalTitle})`,
        summary: sql<string>`coalesce(${articles.summaryKo}, ${articles.originalSummary}, '')`,
        categoryId: articles.categoryId,
        categoryName: categories.name,
        publishedAt: articles.publishedAt,
        collectedAt: articles.collectedAt,
        saved: sql<boolean>`${articles.notionPageId} is not null`,
      })
      .from(articles)
      .innerJoin(categories, eq(articles.categoryId, categories.id))
      // 최신순. 발행일이 없는 기사는 수집일을 기준으로 한다.
      .orderBy(
        desc(sql`coalesce(${articles.publishedAt}, ${articles.collectedAt})`),
        desc(articles.id),
      ),
  ]);

  const lastCollected = articleRows.reduce<Date | null>(
    (latest, a) => (!latest || a.collectedAt > latest ? a.collectedAt : latest),
    null,
  );

  return {
    categories: categoryRows,
    articles: articleRows.map(({ publishedAt, collectedAt, ...a }) => ({
      ...a,
      publishedLabel: dateTime.format(publishedAt ?? collectedAt),
    })),
    lastCollectedLabel: lastCollected ? dateTime.format(lastCollected) : null,
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboardData>>;
