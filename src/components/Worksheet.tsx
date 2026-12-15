import Image from "next/image";
import Link from "next/link";
import { MoveRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { copy } from "@/content/studio-pages";
import EnquiryMemo from "./EnquiryMemo";
import { EndMark } from "./Editorial";

export default function Worksheet({ locale, home = false }: { locale: Locale; home?: boolean }) {
  const c = copy[locale];
  const ja = locale === "ja";
  const Title = home ? "h2" : "h1";
  return (
    <section className={home ? "worksheet home-sheet" : "worksheet full-sheet"}>
      <div className="paperweight" aria-hidden="true" data-float="22">
        <Image loading="eager" unoptimized width={507} height={324} src="/optics/paper.webp" alt="" />
      </div>
      <div className="page-width">
        <div className="sheet-copy">
          {home ? (
            <Link className="kicker sheet-link" href={`/${locale}/contact`}>
              {ja ? "お問い合わせ" : "Contact"}
              <MoveRight aria-hidden="true" />
            </Link>
          ) : (
            <p className="kicker">{ja ? "お問い合わせ" : "Contact"}</p>
          )}
          <Title>
            {ja ? (
              <>
                まず、困っている
                <br />
                <EndMark>作業をひとつ。</EndMark>
              </>
            ) : (
              <>
                Start with one task
                <br />
                <EndMark>you’d like to change.</EndMark>
              </>
            )}
          </Title>
          <p className="notice">
            {ja ? (
              <>
                お問い合わせは受付準備中です。
                <br />
                このページからは送信できません。
              </>
            ) : (
              c.notice
            )}
          </p>
          <EnquiryMemo locale={locale} prompts={c.prompts} actions={c.actions} />
        </div>
      </div>
    </section>
  );
}

export function ProjectBrief({ locale }: { locale: Locale }) {
  const c = copy[locale];
  return (
    <section className="page-width brief" id="worksheet">
      <div>
        <h2>{c.sheetName}</h2>
        <p>{c.sheetLead}</p>
        <p className="small">{c.privacy}</p>
      </div>
      <div>
        <ol>
          {c.prompts.map((line, i) => (
            <li key={line}>
              <span aria-hidden="true">0{i + 1}</span>
              {line}
            </li>
          ))}
        </ol>
        <p className="small">{c.example}</p>
      </div>
    </section>
  );
}
