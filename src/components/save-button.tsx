"use client";

import { useState, useTransition } from "react";
import { saveArticleAction } from "@/app/actions";
import type { SaveResult } from "@/lib/save-article";

type Props = { articleId: number; saved: boolean };

export function SaveButton({ articleId, saved }: Props) {
  const [pending, startTransition] = useTransition();
  const [status, setStatus] = useState<SaveResult["status"] | null>(null);
  const done = saved || status === "saved" || status === "already-saved";

  function save() {
    setStatus(null);
    startTransition(async () => {
      try {
        setStatus((await saveArticleAction(articleId)).status);
      } catch {
        setStatus("error");
      }
    });
  }

  return (
    // 카드 전체를 덮는 원문 링크보다 위에 둔다.
    <div className="relative z-10 ml-auto flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={save}
        disabled={pending || done}
        className={`h-11 rounded-full border px-4 text-[13px] font-bold ${
          done
            ? "cursor-default border-slate-200 bg-slate-100 text-slate-500"
            : "cursor-pointer border-blue-600 bg-blue-600 text-white disabled:cursor-default disabled:opacity-60"
        }`}
      >
        {done ? "저장됨" : pending ? "저장 중…" : "뉴스 저장"}
      </button>
      <p aria-live="polite" className="text-right text-[13px] text-red-600">
        {!done && status === "error" && "저장하지 못했습니다."}
        {!done && status === "not-configured" && "노션 설정을 확인해 주세요."}
      </p>
    </div>
  );
}
