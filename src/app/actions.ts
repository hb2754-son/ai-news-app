"use server";

import Anthropic from "@anthropic-ai/sdk";
import { refresh } from "next/cache";
import { articleStore, deleteArticle, saveStore } from "@/lib/article-store";
import { requireAllowedUser } from "@/lib/auth";
import { enrichArticle } from "@/lib/claude";
import { collectNews, type CollectResult } from "@/lib/collect";
import { enrichPending, type EnrichResult } from "@/lib/enrich";
import { createNotionPage } from "@/lib/notion-api";
import { saveArticle, type SaveResult } from "@/lib/save-article";

export type CollectActionResult = CollectResult & (EnrichResult | { enrichError: true });

async function enrich(): Promise<EnrichResult | { enrichError: true }> {
  try {
    // 함수 실행 시간 제한 안에 끝나도록 대기와 재시도를 줄인다.
    const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
    const model = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
    return await enrichPending(articleStore, (article, names) =>
      enrichArticle(client, model, article, names),
    );
  } catch (error) {
    console.error("번역 단계 실패", error);
    return { enrichError: true };
  }
}

export async function collectNewsAction(): Promise<CollectActionResult> {
  await requireAllowedUser();
  const collected = await collectNews(articleStore);
  const result = { ...collected, ...(await enrich()) };
  refresh();
  return result;
}

export async function deleteArticleAction(articleId: number): Promise<void> {
  await requireAllowedUser();
  if (!Number.isInteger(articleId) || articleId <= 0) throw new Error("잘못된 기사 번호입니다.");
  await deleteArticle(articleId);
  refresh();
}

export async function saveArticleAction(articleId: number): Promise<SaveResult> {
  await requireAllowedUser();
  if (!Number.isInteger(articleId) || articleId <= 0) return { status: "error" };
  const config = {
    token: process.env.NOTION_API_TOKEN?.trim(),
    databaseId: process.env.NOTION_DATABASE_ID?.trim(),
  };
  const result = await saveArticle(articleId, {
    articles: saveStore,
    createPage: (properties) => createNotionPage(properties, config),
  });
  refresh();
  return result;
}
