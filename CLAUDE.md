# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트

개인용 AI 뉴스 수집기. TechCrunch/The Verge AI 섹션 RSS를 수집 → Claude(`claude-haiku-5-5`)가 한 번의 호출로 한국어 제목·요약·카테고리를 생성 → 카드로 표시 → "Notion 저장" 버튼으로 Notion DB에 행 추가. 요구사항의 단일 출처는 `prd.md`이며, 기능을 구현하기 전에 해당 절(§6)을 먼저 읽는다.

화면 구성·동작·스타일은 `ui.md`를 따른다. UI를 만들거나 고치기 전에 읽는다. `ui.md`와 `prd.md`가 어긋나면 `prd.md`를 우선하고 사용자에게 알린다.

## 명령어

```
npm run dev          # 개발 서버
npm run build        # 프로덕션 빌드
npm run lint         # ESLint
npm run typecheck    # tsc --noEmit
npm run db:generate  # drizzle-kit: 스키마 → 마이그레이션 생성
npm run db:push      # 스키마를 Neon DB에 직접 반영
```

테스트 러너는 아직 설정되어 있지 않다. 환경변수는 `.env.example`을 복사해 `.env.local`에 채운다(`drizzle.config.ts`도 `.env.local`을 읽는다).

## 기능 개발 워크플로

새 기능은 `/news-workflow [브랜치 이름]` 명령으로 개발한다. 명령 정의는 저장소 밖의 사용자 홈 `~/.claude/commands/news-workflow.md`에 있다.

1. main 브랜치인지 확인한다. 아니면 경고하고 main으로 이동할지 묻는다.
2. 새 브랜치를 만든다. 이름이 없으면 개발할 기능을 물어보고 영어 소문자-하이픈 형식의 이름을 제안한다.
3. 개발 시작을 안내하고 기술 스택과 컨벤션을 알려준다.
4. 사용자가 "완료" 또는 "done"이라고 하면 변경 파일 목록과 커밋 메시지를 제안하고, 확인 후 커밋해 main에 병합한다.
5. 작업 내용을 요약한다.

## superpowers:writing-plans 사용 안 함

이 프로젝트에서는 `superpowers:writing-plans` 스킬만 사용하지 않는다. 다른 Superpowers 스킬은 그대로 사용한다.

- 다른 스킬(예: `superpowers:brainstorming`)이 다음 단계로 `writing-plans`를 요구해도 건너뛰고, 설계를 승인받은 뒤 바로 구현한다.

## Next.js 주의

`AGENTS.md`에 따르면 이 Next.js 버전은 학습 데이터와 API·규칙이 다를 수 있다. 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 가이드를 읽는다 (예: 미들웨어/프록시, 라우트 핸들러 규칙).

## 아키텍처 (PRD 기반, 일부는 아직 미구현)

현재 구현된 것은 스캐폴딩과 DB 스키마(`src/db/schema.ts`, 연결 `src/db/index.ts`)뿐이다. 나머지는 PRD가 정한 설계를 따른다.

- **인증**: Clerk 로그인 필수 + `ALLOWED_EMAIL` 환경변수와 일치하는 이메일만 허용(신규 가입 차단). 모든 서버 동작(서버 액션/라우트 핸들러)은 실행 전에 로그인과 허용 이메일을 검사해야 한다.
- **수집 흐름**: 버튼 → 서버가 두 RSS를 읽음 → `articles.url`(고유)로 이미 있는 기사는 건너뜀 → 새 기사만 Claude 호출 → 저장. 한 소스·기사가 실패해도 나머지는 저장하고, 결과는 "N건 추가, M건 건너뜀, 실패 소스"로 반환한다. 서버리스 실행 시간 제한 안에 끝나도록 소스당 건수(기본 10)와 동시 처리를 조절한다.
- **카테고리**: `categories.isOther`인 "기타"는 삭제·이름변경 불가. 카테고리 삭제 시 소속 기사는 "기타"로 이동. 새 카테고리 추가 시 기존 기사는 재분류하지 않는다. Claude 분류 프롬프트에는 현재 DB의 카테고리 목록을 넘기고, 맞는 게 없으면 "기타"로 처리한다.
- **Notion 저장**: Notion 호스팅 원격 MCP 서버(`NOTION_MCP_URL`)에 서버가 `@modelcontextprotocol/sdk` 클라이언트로 직접 호출한다. OAuth 토큰은 `notion_auth` 테이블에 저장하고 만료 시 갱신, 갱신 실패 시 재연결 안내. `articles.notionPageId`는 **저장 성공 후에만** 채우며(실패 시 상태 변경 금지), 값이 있으면 재저장을 막는다. MCP 도구 목록과 OAuth 방식은 바뀔 수 있으므로 구현 시 실제 도구 목록을 조회해 확인한다. 앱에서 카테고리 이름을 바꿔도 이미 Notion에 저장된 값은 바꾸지 않는다.
- **비밀값**: API 키·DB URL·토큰은 서버에서만 사용하고 브라우저에 노출하지 않는다(`NEXT_PUBLIC_` 접두사는 Clerk 공개 키에만).

## 실패로 간주되는 경우 (PRD §4)

중복 수집/중복 저장, 앱과 Notion 간 카테고리 값 불일치. 이 두 가지를 깨는 변경은 피한다.
