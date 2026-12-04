import { sql } from "drizzle-orm";
import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  index,
  uniqueIndex,
  jsonb,
} from "drizzle-orm/pg-core";

export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull().unique(),
    sortOrder: integer("sort_order").notNull().default(0),
    isOther: boolean("is_other").notNull().default(false),
  },
  // "기타" 카테고리는 하나만 존재한다.
  (t) => [uniqueIndex("categories_single_other").on(t.isOther).where(sql`${t.isOther}`)],
);

export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull(),
    url: text("url").notNull().unique(),
    originalTitle: text("original_title").notNull(),
    originalSummary: text("original_summary"),
    // 번역 전에는 비어 있다. titleKo가 NULL이면 미처리 기사다.
    titleKo: text("title_ko"),
    summaryKo: text("summary_ko"),
    // 삭제 동작을 지정하지 않는다: 기사를 "기타"로 옮기기 전에는 카테고리를 삭제할 수 없다.
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
    notionPageId: text("notion_page_id"),
    // 저장 중인 기사를 선점해 중복 저장을 막는다.
    notionSavingAt: timestamp("notion_saving_at", { withTimezone: true }),
  },
  (t) => [
    index("articles_category_id_idx").on(t.categoryId),
    index("articles_collected_at_idx").on(t.collectedAt),
  ],
);

// 쓰지 않는다(저장은 NOTION_API_TOKEN 사용). 지우면 db:push가 테이블을 삭제하므로 남겨 둔다.
export const notionAuth = pgTable("notion_auth", {
  id: serial("id").primaryKey(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  clientInfo: jsonb("client_info"),
  pending: jsonb("pending"),
  dataSourceId: text("data_source_id"),
  lockedAt: timestamp("locked_at", { withTimezone: true }),
  databaseLockedAt: timestamp("database_locked_at", { withTimezone: true }),
});
