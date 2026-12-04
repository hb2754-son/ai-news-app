"use server";

import { refresh } from "next/cache";
import { articleStore } from "@/lib/article-store";
import { requireAllowedUser } from "@/lib/auth";
import { collectNews, type CollectResult } from "@/lib/collect";

export async function collectNewsAction(): Promise<CollectResult> {
  await requireAllowedUser();
  const result = await collectNews(articleStore);
  refresh();
  return result;
}
