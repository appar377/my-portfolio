import Image from "next/image";
import Link from "next/link";
import { MoveRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { copy } from "@/content/studio-pages";
import ContactForm from "./ContactForm";
import { EndMark } from "./Editorial";

export default function ContactSection({ locale, home = false }: { locale: Locale; home?: boolean }) {
  const ja = locale === "ja";
  const Heading = home ? "h2" : "h1";
  const label = ja ? "お問い合わせ" : "Contact";
  return (
    <section className="page-width contact-section" aria-labelledby="contact-title">
      <div className="contact-intro">
        <div className="contact-heading">
          {home ? (
            <Link className="kicker contact-link" href={`/${locale}/contact`}>
              {label}<MoveRight aria-hidden="true" />
            </Link>
          ) : <p className="kicker">{label}</p>}
          <Heading id="contact-title">
            {ja ? "つくりたいものを、" : "Tell us about"}
            <br />
            <EndMark>{ja ? "聞かせてください。" : "your project."}</EndMark>
          </Heading>
          <p className="notice">{copy[locale].notice}</p>
        </div>
        <div className="paperweight" aria-hidden="true" data-float="12">
          <Image loading="eager" unoptimized width={507} height={324} src="/optics/paper.webp" alt="" />
        </div>
      </div>
      <ContactForm locale={locale} />
      <noscript>
        {ja ? "お問い合わせの送信にはJavaScriptを有効にしてください。" : "Enable JavaScript to send your enquiry."}
      </noscript>
    </section>
  );
}
