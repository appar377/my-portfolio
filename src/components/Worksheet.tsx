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
        <Image unoptimized width={507} height={324} src="/optics/paper.webp" alt="" />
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
            {home ? (
              <EndMark>{c.sheetTitle}</EndMark>
            ) : ja ? (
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
