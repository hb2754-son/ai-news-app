import { SOURCES, fetchFeed, type FeedArticle, type Source } from "./feeds";

export type ArticleStore = {
  ensureOtherCategory(): Promise<number>;
  /** 저장했으면 true, 이미 있는 URL이면 false */
  insert(article: FeedArticle, categoryId: number): Promise<boolean>;
};

export type CollectResult = {
  added: number;
  skipped: number;
  failed: number;
  failedSources: string[];
};

/** 한 소스나 한 기사가 실패해도 나머지는 저장한다. */
export async function collectNews(
  store: ArticleStore,
  fetchSource: (source: Source, now: Date) => Promise<FeedArticle[]> = fetchFeed,
  now: Date = new Date(),
): Promise<CollectResult> {
  const categoryId = await store.ensureOtherCategory();
  const fetched = await Promise.allSettled(SOURCES.map((s) => fetchSource(s, now)));
  const result: CollectResult = { added: 0, skipped: 0, failed: 0, failedSources: [] };

  for (const [i, feed] of fetched.entries()) {
    if (feed.status === "rejected") {
      console.error(`${SOURCES[i].name} 수집 실패`, feed.reason);
      result.failedSources.push(SOURCES[i].name);
      continue;
    }
    for (const article of feed.value) {
      try {
        if (await store.insert(article, categoryId)) result.added += 1;
        else result.skipped += 1;
      } catch (error) {
        console.error(`기사 저장 실패: ${article.url}`, error);
        result.failed += 1;
      }
    }
  }

  return result;
}
