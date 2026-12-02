import { pgTable, serial, text, integer, boolean, timestamp } from "drizzle-orm/pg-core";

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  sortOrder: integer("sort_order").notNull().default(0),
  isOther: boolean("is_other").notNull().default(false),
});

export const articles = pgTable("articles", {
  id: serial("id").primaryKey(),
  source: text("source").notNull(),
  url: text("url").notNull().unique(),
  originalTitle: text("original_title").notNull(),
  titleKo: text("title_ko").notNull(),
  summaryKo: text("summary_ko").notNull(),
  categoryId: integer("category_id").references(() => categories.id),
  publishedAt: timestamp("published_at"),
  collectedAt: timestamp("collected_at").notNull().defaultNow(),
  notionPageId: text("notion_page_id"),
});

export const notionAuth = pgTable("notion_auth", {
  id: serial("id").primaryKey(),
  accessToken: text("access_token").notNull(),
  refreshToken: text("refresh_token"),
  expiresAt: timestamp("expires_at"),
  databaseId: text("database_id"),
});
