// 노션 "AI 뉴스 북마크" 데이터베이스의 속성으로 바꾼다.

export type ArticleToSave = {
  title: string;
  summary: string;
  category: string;
  url: string;
  publishedAt: Date | null;
};

// 노션 텍스트 속성 한 조각의 길이 제한
const TEXT_MAX = 2000;

/** 선택지 이름에는 쉼표를 쓸 수 없다. */
export const optionName = (name: string) => name.replaceAll(",", "·");

const text = (content: string) => [{ text: { content: content.slice(0, TEXT_MAX) } }];

export function buildProperties(a: ArticleToSave) {
  return {
    제목: { title: text(a.title) },
    요약: { rich_text: text(a.summary) },
    // 없는 선택지는 노션이 추가한다.
    카테고리: { select: { name: optionName(a.category) } },
    // 이 데이터베이스의 "출처"는 URL 속성이라 원문 링크를 넣는다.
    출처: { url: a.url },
    ...(a.publishedAt ? { 날짜: { date: { start: a.publishedAt.toISOString() } } } : {}),
  };
}
