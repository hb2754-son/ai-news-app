"use client";

import { useState, useTransition } from "react";
import { deleteArticleAction } from "@/app/actions";

type Props = { articleId: number; title: string };

export function DeleteButton({ articleId, title }: Props) {
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  function remove() {
    setFailed(false);
    startTransition(async () => {
      try {
        await deleteArticleAction(articleId);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    // 카드 전체를 덮는 원문 링크보다 위에 둔다.
    <div className="absolute top-3 right-3 z-10 flex flex-row-reverse items-center gap-2">
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        aria-label={`뉴스 삭제: ${title}`}
        className="h-11 w-11 cursor-pointer rounded-full text-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-default disabled:opacity-60"
      >
        <span aria-hidden="true">✕</span>
      </button>
      <p aria-live="polite" className="text-[13px] text-red-600">
        {failed && "삭제하지 못했습니다."}
      </p>
    </div>
  );
}
