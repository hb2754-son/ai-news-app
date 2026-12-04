import Parser from "rss-parser";

export type Source = { name: "TechCrunch" | "The Verge"; feedUrl: string };

export const SOURCES: Source[] = [
  { name: "TechCrunch", feedUrl: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { name: "The Verge", feedUrl: "https://www.theverge.com/rss/ai-artificial-intelligence/index.xml" },
];

export type FeedArticle = {
  source: Source["name"];
  url: string;
  originalTitle: string;
  originalSummary: string | null;
  publishedAt: Date;
};

const WINDOW_MS = 24 * 60 * 60 * 1000;
const TIMEOUT_MS = 10_000;
const SUMMARY_MAX = 2000;

/** 발행일이 최근 24시간인 항목만 돌려준다. 제목·링크·발행일이 없는 항목은 제외한다. */
export async function parseFeed(
  xml: string,
  source: Source["name"],
  now: Date,
): Promise<FeedArticle[]> {
  const feed = await new Parser().parseString(xml);

  return feed.items.flatMap((item) => {
    const url = item.link?.trim();
    const originalTitle = item.title?.trim();
    const publishedAt = new Date(item.isoDate ?? item.pubDate ?? "");
    // 해석할 수 없는 날짜는 NaN이라 비교가 거짓이 된다.
    const recent = now.getTime() - publishedAt.getTime() <= WINDOW_MS;
    if (!url || !originalTitle || !recent) return [];

    const summary = (item.contentSnippet || item.summary || "").trim().slice(0, SUMMARY_MAX);
    return [{ source, url, originalTitle, originalSummary: summary || null, publishedAt }];
  });
}

export async function fetchFeed(source: Source, now: Date): Promise<FeedArticle[]> {
  // rss-parser의 parseURL은 TechCrunch에서 403이 나므로 직접 받아서 파싱한다.
  const res = await fetch(source.feedUrl, {
    headers: { "user-agent": "news-reader/1.0" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${source.name} RSS 응답 오류: ${res.status}`);
  return parseFeed(await res.text(), source.name, now);
}
