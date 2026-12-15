"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import type { WorkCase, WorkCategory } from "@/content/work";
import { WorkCard, workCategories } from "./PortfolioUI";

const labels = {
  ja: { all: "すべて", business: "業務アプリ", automation: "業務自動化", frontend: "フロントエンド", game: "ゲーム" },
  en: { all: "All", business: "Business apps", automation: "Automation", frontend: "Frontend", game: "Games" },
};

type WorkSummary = Pick<WorkCase, "id" | "title" | "category">;

export default function WorkExplorer({ locale, entries }: { locale: Locale; entries: WorkSummary[] }) {
  const [category, setCategory] = useState<WorkCategory | "all">("all");
  const visible = entries.filter((work) => category === "all" || work.category === category);

  return (
    <>
      <div className="filters" role="group" aria-label={locale === "ja" ? "実績の絞り込み" : "Filter work"}>
        {(["all", ...workCategories] as const).map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setCategory(item)}
            aria-pressed={category === item}
          >
            <Check size={16} aria-hidden="true" />
            {labels[locale][item]}
          </button>
        ))}
      </div>
      <p className="result-count" role="status">
        {locale === "ja"
          ? `${visible.length}件を表示 / 全${entries.length}件`
          : `Showing ${visible.length} of ${entries.length} case studies`}
      </p>
      <div className="work-grid">
        {visible.map((work) => (
          <WorkCard key={work.id} work={work} locale={locale} headingLevel="h2" />
        ))}
      </div>
    </>
  );
}
