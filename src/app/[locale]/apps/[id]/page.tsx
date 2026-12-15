import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { setPageLocale } from "@/i18n/page-locale";
import { appProjects, productNotice, appUsageLinks } from "@/content/apps";
import { ProductArt } from "@/components/Products";
import { Tags } from "@/components/PortfolioUI";

type Props = { params: Promise<{ locale: Locale; id: string }> };

export function generateStaticParams() {
  return appProjects.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params;
  const app = appProjects.find((entry) => entry.id === id);
  if (!app) notFound();
  return { title: app.name[locale], description: app.summary[locale] };
}

export default async function AppDetail({ params }: Props) {
  const { id } = await params;
  const locale = await setPageLocale(params);
  const ja = locale === "ja";
  const app = appProjects.find((item) => item.id === id);
  if (!app) notFound();
  const released = app.status === "published";
  return (
    <article className="page-width inner-page case-page product-page">
      <Link className="text-link back" href={`/${locale}/apps`}>
        <ArrowLeft aria-hidden="true" />{ja ? "自社プロダクト一覧へ" : "All products"}
      </Link>
      <header className="detail-hero">
        <div>
          <p className="field">{productNotice(app, locale)}</p>
          <h1>{app.name[locale]}</h1>
          <p className="lead">{app.summary[locale]}</p>
          {appUsageLinks(app).map((link) => (
            <a key={link.url} className={link.kind === "source" ? "text-link" : "button"}
              href={link.url} target="_blank" rel="noopener noreferrer">
              {link.label[locale]}<ExternalLink aria-hidden="true" />
            </a>
          ))}
        </div>
        {app.screens.length ? (
          app.screens.map((screen) => (
            <figure key={screen.src}>
              <Image src={screen.src} width={screen.width} height={screen.height} alt={app.name[locale]} sizes="(max-width: 800px) 100vw, 50vw" />
              <figcaption className="note">{screen.caption[locale]}</figcaption>
            </figure>
          ))
        ) : <ProductArt id={id} />}
      </header>
      <div className="case-body">
        <section>
          <h2>{ja ? "プロダクトの背景" : "Background"}</h2>
          <p>{app.background[locale]}</p>
          {!!app.technologies.length && <Tags items={app.technologies} />}
        </section>
        <section>
          <h2>{released ? (ja ? "できること" : "Features") : (ja ? "開発中の機能" : "Planned features")}</h2>
          <ul>{app.features.map((feature) => <li key={feature.en}>{feature[locale]}</li>)}</ul>
        </section>
      </div>
    </article>
  );
}
