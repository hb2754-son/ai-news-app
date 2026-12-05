"use client";

import { useState } from "react";
import { DeleteButton } from "@/components/delete-button";
import { SaveButton } from "@/components/save-button";
import type { DashboardData } from "@/lib/dashboard";
import { filterByKeyword } from "@/lib/search";

const PAGE_SIZE = 9;
const MAX_PAGE_BUTTONS = 5;

type Props = Pick<DashboardData, "categories" | "articles">;

export function NewsBoard({ categories, articles }: Props) {
  const [categoryId, setCategoryId] = useState<number | null>(null); // null = 전체
  const [page, setPage] = useState(1);
  const [input, setInput] = useState("");
  const [query, setQuery] = useState(""); // 검색 버튼이나 Enter로 확정한 검색어

  const inCategory =
    categoryId === null ? articles : articles.filter((a) => a.categoryId === categoryId);
  const filtered = filterByKeyword(inCategory, query);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function selectCategory(id: number | null) {
    setCategoryId(id);
    setPage(1);
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[{ id: null, name: "전체" }, ...categories].map((c) => {
            const selected = c.id === categoryId;
            return (
              <button
                key={c.id ?? "all"}
                type="button"
                aria-pressed={selected}
                onClick={() => selectCategory(c.id)}
                className={`h-11 cursor-pointer rounded-full border px-5 text-[15px] font-medium ${
                  selected
                    ? "border-blue-600 bg-blue-600 text-white"
                    : "border-slate-300 bg-white text-slate-700"
                }`}
              >
                {c.name}
              </button>
            );
          })}
        </div>

        {/* form이라서 Enter와 "검색" 버튼이 같은 동작을 한다. */}
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(input.trim());
            setPage(1);
          }}
          className="ml-auto flex w-full gap-2 sm:w-80"
        >
          <input
            type="search"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            aria-label="뉴스 검색어"
            placeholder="검색어를 입력하세요"
            className="h-11 min-w-0 flex-1 rounded-full border border-slate-300 bg-white px-5 text-[15px] focus:border-blue-600"
          />
          <button
            type="submit"
            className="h-11 shrink-0 cursor-pointer rounded-full border border-blue-600 bg-blue-600 px-5 text-[15px] font-medium text-white"
          >
            검색
          </button>
        </form>
      </div>

      {visible.length === 0 ? (
        <p className="py-16 text-center text-slate-500">
          {query
            ? "검색 결과가 없습니다."
            : categoryId === null
              ? "아직 수집한 뉴스가 없습니다."
              : "이 카테고리에는 아직 뉴스가 없습니다."}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((a) => (
            <li key={a.id}>
              {/* 버튼은 링크 안에 둘 수 없다. 원문 링크를 카드 전체로 늘려 클릭 영역을 만든다. */}
              <article className="relative flex h-full flex-col items-start gap-3 rounded-2xl border border-slate-200 bg-white p-6 transition hover:border-blue-600 hover:shadow-lg">
                <span className="rounded-full bg-blue-50 px-3 py-1 text-[13px] font-bold text-blue-700">
                  {a.categoryName}
                </span>
                <DeleteButton articleId={a.id} title={a.title} />
                <h2 className="text-[19px] leading-normal font-bold">{a.title}</h2>
                <p className="text-[15px] leading-relaxed text-slate-600">{a.summary}</p>
                <p className="mt-auto w-full border-t border-slate-100 pt-3 text-[13px] text-slate-500">
                  {a.source} · {a.publishedLabel}
                </p>
                <div className="flex w-full items-start justify-between gap-3">
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`원문 보기: ${a.title}`}
                    className="text-[13px] leading-[44px] font-bold text-blue-600 after:absolute after:inset-0 after:rounded-2xl"
                  >
                    원문 보기 →
                  </a>
                  <SaveButton articleId={a.id} saved={a.saved} />
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}

      {filtered.length > PAGE_SIZE && (
        <Pagination page={currentPage} totalPages={totalPages} onChange={setPage} />
      )}
    </>
  );
}

function Pagination({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  // 현재 페이지를 가능한 한 가운데에 둔다.
  const count = Math.min(MAX_PAGE_BUTTONS, totalPages);
  const start = Math.max(1, Math.min(page - Math.floor(count / 2), totalPages - count + 1));
  const numbers = Array.from({ length: count }, (_, i) => start + i);

  const base = "h-11 min-w-11 rounded-lg border px-3.5 text-[15px] font-medium";
  const normal = "border-slate-300 bg-white text-slate-700 cursor-pointer";
  const disabled = "border-slate-300 bg-white text-slate-400 cursor-default";

  return (
    <nav aria-label="페이지 이동" className="flex flex-wrap items-center justify-center gap-2 pt-4">
      <button
        type="button"
        disabled={page === 1}
        onClick={() => onChange(1)}
        className={`${base} ${page === 1 ? disabled : normal}`}
      >
        처음
      </button>
      {numbers.map((n) => (
        <button
          key={n}
          type="button"
          aria-current={n === page ? "page" : undefined}
          onClick={() => onChange(n)}
          className={`${base} ${n === page ? "border-blue-600 bg-blue-600 text-white" : normal}`}
        >
          {n}
        </button>
      ))}
      <button
        type="button"
        disabled={page === totalPages}
        onClick={() => onChange(totalPages)}
        className={`${base} ${page === totalPages ? disabled : normal}`}
      >
        최종
      </button>
    </nav>
  );
}
