import type { Metadata } from "next";
import Link from "next/link";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { PageIntro } from "@/components/PortfolioUI";
import EnquiryMemo from "@/components/EnquiryMemo";

const copy = {
  ja: {
    title: "ご相談の準備",
    body: "依頼したいことが固まっていなくても、今の手順と困っていることから相談内容を整理できます。",
  },
  en: {
    title: "Plan your enquiry",
    body: "You can start a brief before the scope is clear. Describe the current workflow and where you get stuck.",
  },
};

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const locale = await setPageLocale(params);
  return { title: copy[locale].title, description: copy[locale].body };
}

export default async function Contact({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  return (
    <div className="page-width inner-page enquiry-page">
      <PageIntro eyebrow="Abocado / Enquiries" {...copy[locale]} />
      <section className="pending">
        <h2>{ja ? "お問い合わせは受付準備中です" : "Online enquiries are not open yet"}</h2>
        <p>{ja ? "このページからメッセージは送信できません。窓口が決まり次第、こちらでご案内します。" : "You cannot send a message from this page. Contact details will appear here when available."}</p>
      </section>
      <EnquiryMemo locale={locale} />
      <Link className="text-link" href={`/${locale}/services`}>{ja ? "依頼できることを確認する" : "Explore our services"}</Link>
    </div>
  );
}
