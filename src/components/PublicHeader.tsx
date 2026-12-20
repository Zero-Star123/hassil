import React from "react";
import Link from "next/link";
import { ThemeToggle } from "./ThemeToggle";

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
        <Link href="/welcome" className="flex items-center gap-2 font-bold text-lg text-[#0f3d3e]">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f3d3e] text-white">
            ح
          </span>
          <span>حصّل</span>
          <span className="text-xs font-normal text-slate-400">HASSIL</span>
        </Link>

        <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-slate-700 whitespace-nowrap">
          <Link href="/welcome#how" className="hover:text-[#0f3d3e]">كيف يعمل</Link>
          <Link href="/welcome#sectors" className="hover:text-[#0f3d3e]">القطاعات</Link>
          <Link href="/pricing" className="hover:text-[#0f3d3e]">الأسعار</Link>
          <Link href="/demo" className="hover:text-[#0f3d3e]">حاسبة DSO وطلب عرض</Link>
          <Link href="/policies" className="hover:text-[#0f3d3e]">السياسات والأمان</Link>
        </nav>

        <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
          <ThemeToggle compact />
          <Link
            href="/login"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            تسجيل الدخول
          </Link>
          <Link
            href="/signup"
            className="rounded-lg bg-[#0f3d3e] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0b2e2f]"
          >
            ابدأ مجاناً
          </Link>
        </div>
      </div>
    </header>
  );
}
