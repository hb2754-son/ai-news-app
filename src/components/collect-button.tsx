"use client";

import { useState, useTransition } from "react";
import { collectNewsAction, type CollectActionResult } from "@/app/actions";

function describe(result: CollectActionResult) {
  const { added, skipped, failed, failedSources } = result;
  let message = `${added}건 추가, ${skipped}건 건너뜀`;
  if (failed > 0) message += `, ${failed}건 실패`;
  if (failedSources.length > 0) message += ` · 실패 소스: ${failedSources.join(", ")}`;
  if ("enrichError" in result) return `${message} · 번역하지 못했습니다`;

  message += ` · 번역 ${result.enriched}건`;
  if (result.enrichFailed > 0) message += `, 번역 실패 ${result.enrichFailed}건`;
  if (result.remaining > 0) message += `, 남은 ${result.remaining}건`;
  return message;
}

export function CollectButton() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");

  function collect() {
    setMessage("");
    startTransition(async () => {
      try {
        setMessage(describe(await collectNewsAction()));
      } catch {
        setMessage("뉴스를 가져오지 못했습니다.");
      }
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={collect}
        disabled={pending}
        className="h-11 cursor-pointer rounded-full bg-blue-600 px-5 text-[15px] font-medium text-white disabled:cursor-default disabled:opacity-60"
      >
        {pending ? "수집 중…" : "뉴스 가져오기"}
      </button>
      <p aria-live="polite" className="text-[13px] text-slate-500">
        {message}
      </p>
    </div>
  );
}
