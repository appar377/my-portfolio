"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { MoveRight, ArrowUpRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { entries, filters, type Filter } from "@/content/work-index";
import { WorkImage } from "./Editorial";

type Props = { locale: Locale; labels: readonly string[]; home?: boolean };

export default function WorkExplorer({ locale, labels, home = false }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [active, setActive] = useState("");
  const ja = locale === "ja";
  const available = home
    ? entries.slice(0, 2)
    : entries.filter((item) => filter === "all" || item.filter === filter);
  const front = available.find((item) => item.id === active) ?? available[0];
  const behind = available.find((item) => item.id !== front.id);
  const route = `/${locale}/creations/`;

  useEffect(() => {
    if (home) return;
    function sync() {
      const param = new URL(location.href).searchParams.get("filter");
      setFilter(filters.find((key) => key === param) ?? "all");
      setActive("");
    }
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, [home]);

  function select(key: Filter) {
    if (key === filter) return;
    const url = new URL(location.href);
    if (key === "all") url.searchParams.delete("filter");
    else url.searchParams.set("filter", key);
    history.pushState(null, "", url);
    window.dispatchEvent(new Event("filterchange"));
    setFilter(key);
    setActive("");
  }
  return (
    <div className={home ? "folio featured" : "folio catalogue"}>
      {!home && (
        <>
          <div className="filters" role="group" aria-label={ja ? "事例を絞り込む" : "Filter work"}>
            {filters.map((key, i) => (
              <button
                type="button"
                key={key}
                aria-pressed={filter === key}
                aria-controls="results"
                onClick={() => select(key)}
              >
                {labels[i]}
              </button>
            ))}
          </div>
          <p className="sr-only" role="status">
            {ja
              ? `${available.length}件の事例`
              : `${available.length} project${available.length === 1 ? "" : "s"}`}
          </p>
        </>
      )}
      <div className="prints" data-float="35">
        {behind && (
          <div key={behind.id} className="print back-print" aria-hidden="true">
            <WorkImage work={behind} />
          </div>
        )}
        <Link
          key={front.id}
          className="print front-print"
          href={route + front.id}
          aria-label={front[locale].name}
          tabIndex={-1}
        >
          <WorkImage work={front} priority={!home} />
          <div className="mobile-print">
            <WorkImage work={front} mobile priority={!home} />
          </div>
        </Link>
      </div>
      <ul className="work-list" id="results">
        {available.map((entry) => (
          <li key={entry.id} className={entry.id === front.id ? "active" : undefined}>
            <Link
              href={route + entry.id}
              onFocus={() => setActive(entry.id)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") setActive(entry.id);
              }}
            >
              <span className="work-name">{entry[locale].name}</span>
              <MoveRight className="row-arrow" aria-hidden="true" />
              <ArrowUpRight className="mobile-arrow" aria-hidden="true" />
              <span className="work-deck">{entry[locale].caption}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
