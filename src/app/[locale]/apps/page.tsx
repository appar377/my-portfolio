import type { Metadata } from "next";
import Link from "next/link";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";
import { brandCopy } from "@/content/brand";
import Products from "@/components/Products";
import { ContactCallout, PageIntro } from "@/components/PortfolioUI";

const intro = {
  ja: "Abocadoが自ら企画し、開発しているプロダクトです。コーヒーや料理のような日常の楽しみを、試したり、記録したりできる形にしています。",
  en: "Products conceived and developed by Abocado. They help people experiment with coffee, document cooking and revisit everyday experiences.",
};

export async function generateMetadata({ params }: LocalePageProps): Promise<Metadata> {
  const locale = await setPageLocale(params);
  return { title: brandCopy[locale].products, description: intro[locale] };
}

export default async function AppIndex({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  return (
    <>
      <div className="page-width">
        <PageIntro eyebrow="Abocado / Products" title={brandCopy[locale].products} body={intro[locale]} />
      </div>
      <Products locale={locale} index />
      <div className="page-width archive-link">
        <Link className="text-link" href={`/${locale}/apps/abocado-portfolio`}>
          {locale === "ja" ? "このサイトの制作記録" : "About the making of this site"}
        </Link>
      </div>
      <ContactCallout locale={locale} />
    </>
  );
}
