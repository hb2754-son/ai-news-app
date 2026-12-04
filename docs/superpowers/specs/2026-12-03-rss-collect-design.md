# 뉴스 가져오기 (RSS 수집) 설계

상태: 승인됨 (2026-12-03, A안)

## 목적
대시보드의 "뉴스 가져오기" 버튼으로 TechCrunch AI와 The Verge AI의 최근 24시간 RSS 기사를 `articles`에 저장한다. 번역·요약·분류(Claude)는 다음 단계에서 붙인다.

## 목표 / 비목표
- 목표: 수집, 저장, 중복 방지, 결과 표시, 목록 갱신
- 비목표: Claude 호출, 카테고리 분류, Notion 저장, 자동 주기 수집
- 실패: 같은 URL이 두 번 저장됨. 한 소스의 실패로 다른 소스까지 저장되지 않음

## 접근 방법
- **A (선택):** `title_ko`, `summary_ko`를 NULL 허용으로 바꾸고 `original_summary`를 추가한다. 마이그레이션이 필요하지만 미처리 기사를 `title_ko IS NULL`로 구분할 수 있다.
- B (탈락): 영어 원문을 한국어 칸에 저장한다. 변경은 적지만 미처리 기사를 구분하기 어렵고 칸의 의미가 흐려진다.

## 설계
- 흐름: `components/collect-button.tsx` → `app/actions.ts`(서버 액션, `requireAllowedUser()`) → `lib/collect.ts` → `lib/feeds.ts`
- 소스
  - TechCrunch: `https://techcrunch.com/category/artificial-intelligence/feed/`
  - The Verge: `https://www.theverge.com/rss/ai-artificial-intelligence/index.xml`
- 읽기: 두 소스를 동시에, 소스당 제한 시간 10초. `fetch`로 받아 `rss-parser`의 `parseString`으로 파싱한다(`parseURL`은 TechCrunch에서 403).
- 필터: 발행일이 최근 24시간인 항목. 발행일·제목·링크가 없는 항목은 제외한다.
- 저장: "기타" 카테고리가 없으면 만든다. 모든 기사는 "기타"로 저장한다. `url` 충돌은 건너뛴다.
- 결과: "N건 추가, M건 건너뜀, 실패 소스". 진행 중에는 버튼 문구 "수집 중…", 비활성.
- 표시: 한국어 값이 없으면 영문 원제목·원요약을 보여 준다.

## 제약
- 서버 액션은 실행 전에 로그인·허용 이메일을 검사한다.
- 비밀값은 서버에서만 사용한다.

## 문서와의 차이
- `prd.md` §5·§6.2: "소스당 최신 10건" → "최근 24시간"으로 고친다.
- 버튼 이름은 `prd.md`의 "뉴스 가져오기"를 쓴다(`ui.md`는 "새로고침").
- 마지막 수집 시간은 저장된 기사 기준을 유지한다(새 기사가 0건이면 바뀌지 않는다).

## 다음 단계에 넘기는 것
Claude를 붙일 때는 새 기사뿐 아니라 `title_ko IS NULL`인 기사도 처리해야 한다.

## 구현자 재량
함수·타입 이름, 오류 문구, `original_summary` 길이 정리 방식.
