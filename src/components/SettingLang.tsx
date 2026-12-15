"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import type { Locale } from "@/i18n/routing";

// A filter or hash can change without the pathname changing. During Back
// or Forward the router can also remount a language switch after popstate.
function subscribe(sync: () => void) {
  const events = ["pageshow", "hashchange", "popstate", "filterchange"];
  for (const event of events) window.addEventListener(event, sync);
  return () => {
    for (const event of events) window.removeEventListener(event, sync);
  };
}

const suffix = () => window.location.search + window.location.hash;
const initial = () => "";

export default function SettingLang({
  locale,
  onNavigate,
}: {
  locale: Locale;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const route = pathname.replace(/^\/(ja|en)(?=\/|$)/, "");
  const query = useSyncExternalStore(subscribe, suffix, initial);
  return (
    <nav className="language-switch" aria-label={locale === "ja" ? "表示言語" : "Language"}>
      {(["ja", "en"] as const).map((language) => (
        <Link
          key={language}
          href={`/${language}${route}${query}`}
          onClick={onNavigate}
          prefetch={false}
          hrefLang={language}
          lang={language}
          aria-current={locale === language ? "page" : undefined}
          aria-label={language === "ja" ? "日本語" : "English"}
        >
          {language.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
