import assert from "node:assert/strict";
import { test } from "node:test";
import { parseFeed } from "./feeds";

const NOW = new Date("2026-12-03T12:00:00Z");
const item = (title: string, link: string, date: string, desc = "") =>
  `<item><title>${title}</title><link>${link}</link><pubDate>${date}</pubDate><description>${desc}</description></item>`;
const rss = (...items: string[]) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>t</title>${items.join("")}</channel></rss>`;

test("최근 24시간 항목만 남긴다", async () => {
  const out = await parseFeed(
    rss(
      item("new", "https://a.com/1", "Thu, 03 Dec 2026 11:00:00 GMT", "&lt;p&gt;hello&lt;/p&gt;"),
      item("edge", "https://a.com/2", "Wed, 02 Dec 2026 12:00:00 GMT"),
      item("old", "https://a.com/3", "Wed, 02 Dec 2026 11:59:59 GMT"),
    ),
    "TechCrunch",
    NOW,
  );
  assert.deepEqual(out.map((a) => a.originalTitle), ["new", "edge"]);
  assert.equal(out[0].originalSummary, "hello");
  assert.equal(out[1].originalSummary, null);
  assert.equal(out[0].source, "TechCrunch");
});

test("제목·링크·발행일이 없거나 날짜가 잘못된 항목은 제외한다", async () => {
  const d = "Thu, 03 Dec 2026 11:00:00 GMT";
  const out = await parseFeed(
    rss(
      item("", "https://a.com/1", d),
      item("no link", "", d),
      item("no date", "https://a.com/2", ""),
      item("bad date", "https://a.com/3", "yesterday"),
      item("ok", "https://a.com/4", d),
    ),
    "The Verge",
    NOW,
  );
  assert.deepEqual(out.map((a) => a.originalTitle), ["ok"]);
});

test("RSS가 아닌 본문은 오류", async () => {
  await assert.rejects(parseFeed("<html><body>blocked</body></html>", "TechCrunch", NOW));
});

test("RSS 요약은 2000자까지만 남긴다", async () => {
  const [out] = await parseFeed(
    rss(item("long", "https://a.com/1", "Thu, 03 Dec 2026 11:00:00 GMT", "a".repeat(2500))),
    "The Verge",
    NOW,
  );
  assert.equal(out.originalSummary?.length, 2000);
});
