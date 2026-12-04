import type { EnrichInput, Enrichment } from "./claude";

export type PendingArticle = EnrichInput & { id: number };
export type Category = { id: number; name: string; isOther: boolean };

export type EnrichStore = {
  listCategories(): Promise<Category[]>;
  /** 번역 전 기사, 최신순 */
  listPending(limit: number): Promise<PendingArticle[]>;
  countPending(): Promise<number>;
  saveEnrichment(
    id: number,
    value: { titleKo: string; summaryKo: string; categoryId: number },
  ): Promise<void>;
};

export type EnrichResult = { enriched: number; enrichFailed: number; remaining: number };

export const LIMIT = 30;
export const CONCURRENCY = 5;
export const TIME_BUDGET_MS = 30_000;

/** 한 기사가 실패해도 나머지는 처리한다. 실패한 기사는 미처리로 남아 다음에 다시 시도한다. */
export async function enrichPending(
  store: EnrichStore,
  enrich: (article: PendingArticle, categoryNames: string[]) => Promise<Enrichment>,
  now: () => number = Date.now,
): Promise<EnrichResult> {
  const startedAt = now();
  const [categories, pending] = await Promise.all([
    store.listCategories(),
    store.listPending(LIMIT),
  ]);
  const names = categories.map((c) => c.name);
  const other = categories.find((c) => c.isOther);
  if (!other) throw new Error('"기타" 카테고리가 없습니다.');

  let enriched = 0;
  let enrichFailed = 0;

  for (let i = 0; i < pending.length; i += CONCURRENCY) {
    if (now() - startedAt > TIME_BUDGET_MS) break;
    await Promise.all(
      pending.slice(i, i + CONCURRENCY).map(async (article) => {
        try {
          const { titleKo, summaryKo, category } = await enrich(article, names);
          const categoryId = categories.find((c) => c.name === category)?.id ?? other.id;
          await store.saveEnrichment(article.id, { titleKo, summaryKo, categoryId });
          enriched += 1;
        } catch (error) {
          console.error(`기사 번역 실패: ${article.id}`, error);
          enrichFailed += 1;
        }
      }),
    );
  }

  return { enriched, enrichFailed, remaining: await store.countPending() };
}
