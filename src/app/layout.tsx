import { ClerkProvider } from "@clerk/nextjs";
import type { Metadata } from "next";
import { Noto_Sans_KR } from "next/font/google";
import "./globals.css";

const notoSansKr = Noto_Sans_KR({
  variable: "--font-noto-sans-kr",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "AI 뉴스 수집기",
  description: "개인용 AI 뉴스 수집기",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="ko"
      className={`${notoSansKr.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ClerkProvider>{children}</ClerkProvider>
        {/* mt-auto: 내용이 짧아도 화면 아래에 붙는다. */}
        <footer className="mt-auto border-t border-slate-200 bg-white py-6">
          <p className="mx-auto max-w-[1120px] px-6 text-center text-[13px] text-slate-500">
            Copyright 2026 AI 뉴스 수집기. Powered by Claude
          </p>
        </footer>
      </body>
    </html>
  );
}
