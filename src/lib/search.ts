const normalize = (text: string) => text.normalize("NFC").toLowerCase();

/** 검색어의 모든 단어가 제목이나 요약에 있는 항목만 남긴다. 검색어가 비면 전부 남긴다. */
export function filterByKeyword<T extends { title: string; summary: string }>(
  items: T[],
  query: string,
): T[] {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  return items.filter((item) => {
    const text = normalize(`${item.title} ${item.summary}`);
    return words.every((word) => text.includes(word));
  });
}
