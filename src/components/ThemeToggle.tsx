"use client";

import React from "react";
import { Moon, Sun } from "lucide-react";

let themeTimer: ReturnType<typeof setTimeout> | null = null;

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  function toggleTheme() {
    const root = document.documentElement;
    const nextDark = !root.classList.contains("dark");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!reducedMotion) {
      root.classList.add("hassil-theme-switching");
      if (themeTimer) clearTimeout(themeTimer);
      themeTimer = setTimeout(() => {
        root.classList.remove("hassil-theme-switching");
      }, 600);
    }

    root.classList.toggle("dark", nextDark);
    document.cookie = `hassil_theme=${nextDark ? "dark" : "light"}; path=/; max-age=31536000; SameSite=Lax`;
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="تبديل الوضع الليلي والنهاري"
      title="تبديل الوضع الليلي والنهاري"
      className="hassil-theme-btn inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 active:scale-95 transition-all cursor-pointer"
    >
      <span className="relative inline-flex h-3.5 w-3.5 items-center justify-center shrink-0">
        <Sun className="hassil-theme-icon-sun w-3.5 h-3.5 text-amber-400" />
        <Moon className="hassil-theme-icon-moon w-3.5 h-3.5 text-teal-800" />
      </span>
      {!compact && (
        <>
          <span className="hidden dark:inline">نهاري</span>
          <span className="inline dark:hidden">ليلي</span>
        </>
      )}
    </button>
  );
}
