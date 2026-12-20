import type { Metadata } from "next";
import { cookies } from "next/headers";
import { IBM_Plex_Sans_Arabic, Inter } from "next/font/google";
import "./globals.css";
import { getServerLocale } from "@/lib/i18n/server-locale";

const ibmPlexArabic = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-arabic",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-latin",
});

export const metadata: Metadata = {
  title: "حصّل (HASSIL) | منصة إدارة المستحقات والتحصيل المالي",
  description:
    "منصة SaaS سعودية لإدارة الفواتير الآجلة، وعود الدفع، النزاعات، وتذكيرات التحصيل دون تغيير نظامك المحاسبي.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getServerLocale();
  const cookieStore = await cookies();
  const isDark = cookieStore.get("hassil_theme")?.value === "dark";
  const dir = locale === "ar" ? "rtl" : "ltr";

  return (
    <html
      lang={locale}
      dir={dir}
      className={`${ibmPlexArabic.variable} ${inter.variable}${isDark ? " dark" : ""}`}
    >
      <body
        className="min-h-screen antialiased"
        style={{
          fontFamily:
            locale === "ar"
              ? "var(--font-arabic), var(--font-latin), sans-serif"
              : "var(--font-latin), var(--font-arabic), sans-serif",
        }}
      >
        {children}
      </body>
    </html>
  );
}
