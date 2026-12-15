import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { MoveRight } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import type { WorkCase, WorkCategory } from "@/content/work";
import { brandCopy } from "@/content/brand";
import { caseFor } from "@/content/case-studies";

export const workCategories = [
  "business", "automation", "frontend", "game",
] as const satisfies readonly WorkCategory[];

export function Tags({ items }: { items: readonly string[] }) {
  return <ul className="tags">{items.map((item) => <li key={item}>{item}</li>)}</ul>;
}

export function WorkGraphic({ id, detail = false }: { id: string; detail?: boolean }) {
  return (
    <div className="case-image" data-parallax="">
      <Image
        src={`/images/atelier/${caseFor(id).photo}.webp`}
        alt=""
        fill
        sizes={detail ? "(max-width: 800px) 100vw, 50vw" : "(max-width: 640px) 100vw, (max-width: 960px) 50vw, 33vw"}
        priority={detail}
        unoptimized
      />
    </div>
  );
}

export function WorkCard({
  work, locale, headingLevel: Heading = "h3",
}: {
  work: Pick<WorkCase, "id" | "title">;
  locale: Locale;
  headingLevel?: "h2" | "h3";
}) {
  const study = caseFor(work.id);
  return (
    <article className="work-card">
      <Link className="work-card-link" href={`/${locale}/creations/${work.id}`} data-preview="">
        <WorkGraphic id={work.id} />
        <div className="work-caption">
          <span className="field">{study.field[locale]}</span>
          <Heading>{work.title[locale]}</Heading>
          <p>{study.result[locale]}</p>
        </div>
      </Link>
    </article>
  );
}

export function PageIntro({
  eyebrow, title, body, children,
}: {
  eyebrow?: string;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <header className="page-intro">
      {eyebrow ? <p className="kicker">{eyebrow}</p> : null}
      <h1>{title}</h1>
      <p className="lead">{body}</p>
      {children}
    </header>
  );
}

export function ContactCallout({ locale }: { locale: Locale }) {
  const copy = brandCopy[locale];
  return (
    <section className="enquiry-band">
      <div className="page-width enquiry-layout">
        <div>
          <h2>{locale === "ja" ? "どの作業を変えたいですか？" : "What would you like to change?"}</h2>
          <p>{locale === "ja" ? "今の手順と、困っていること。まずはこの二つから、相談用のメモを作れます。" : "Start a project brief with two things. How does the task work today, and where do you get stuck?"}</p>
        </div>
        <div>
          <Link className="button" href={`/${locale}/contact`}>{copy.contact}<MoveRight aria-hidden="true" /></Link>
          <small>{copy.status}</small>
        </div>
      </div>
    </section>
  );
}
