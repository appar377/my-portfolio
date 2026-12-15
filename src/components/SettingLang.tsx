"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { Locale } from "@/i18n/routing";

export default function SettingLang({
  locale,
  onNavigate,
}: {
  locale: Locale;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const route = pathname.replace(/^\/(ja|en)(?=\/|$)/, "");
  const [suffix, setSuffix] = useState("");
  useEffect(() => {
    function sync() {
      setSuffix(location.search + location.hash);
    }
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    window.addEventListener("filterchange", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
      window.removeEventListener("filterchange", sync);
    };
  }, [pathname]);
  return (
    <nav className="language-switch" aria-label={locale === "ja" ? "表示言語" : "Language"}>
      {(["ja", "en"] as const).map((language) => (
        <a
          key={language}
          href={`/${language}${route}${suffix}`}
          onClick={onNavigate}
          hrefLang={language}
          lang={language}
          aria-current={locale === language ? "page" : undefined}
          aria-label={language === "ja" ? "日本語" : "English"}
        >
          {language.toUpperCase()}
        </a>
      ))}
    </nav>
  );
}
