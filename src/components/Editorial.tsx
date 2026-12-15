import Link from "next/link";
import Image from "next/image";
import { MoveRight } from "lucide-react";
import type { ReactNode } from "react";
import type { Locale } from "@/i18n/routing";
import { copy } from "@/content/studio-pages";
import type { Entry } from "@/content/work-index";

export function LineLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link className="line-link" href={href}>
      {children}
      <MoveRight aria-hidden="true" />
    </Link>
  );
}

export function EndMark({ children }: { children: string }) {
  if (!/[。.]$/.test(children)) return <>{children}</>;
  return (
    <>
      {children.slice(0, -1)}
      <span className="stop">{children.slice(-1)}</span>
    </>
  );
}

export function WorkImage({
  work,
  priority = false,
  mobile = false,
}: {
  work: Entry;
  priority?: boolean;
  mobile?: boolean;
}) {
  const src = work.image === "car" && mobile ? "car-mobile" : work.image;
  return (
    <Image
      aria-hidden="true"
      alt=""
      width={460}
      height={240}
      unoptimized
      priority={priority}
      loading={priority ? undefined : "eager"}
      src={`/optics/${src}.webp`}
      className="work-image"
    />
  );
}

export function Arch() {
  return (
    <div className="arch" aria-hidden="true" data-float="24">
      <Image loading="eager" unoptimized alt="" width={332} height={343} src="/optics/arch.webp" />
    </div>
  );
}

export function Stages({ locale, expanded = false }: { locale: Locale; expanded?: boolean }) {
  const c = copy[locale];
  return (
    <div className={expanded ? "stages is-expanded" : "stages"}>
      <div className="prisms" data-float="12" aria-hidden="true">
        <picture>
          <source
            media="(max-width: 700px)"
            width={467}
            height={240}
            srcSet="/optics/steps-mobile.webp"
          />
          <Image loading="eager" unoptimized alt="" width={802} height={140} src="/optics/steps.webp" />
        </picture>
      </div>
      <ol className="stage-list">
        {c.stages.map(({ short, name, body }, i) => (
          <li key={short}>
            <span className="stage-number" aria-hidden="true">
              0{i + 1}
            </span>
            <div>
              {expanded ? (
                <>
                  <h2>{name}</h2>
                  <p>{body}</p>
                </>
              ) : (
                <strong>{short}</strong>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ContactLink({ locale }: { locale: Locale }) {
  return (
    <aside className="next-contact page-width">
      <LineLink href={`/${locale}/contact`}>{copy[locale].briefLink}</LineLink>
      <p>
        {locale === "ja"
          ? "受付準備中です。整理シートはコピー・保存専用です。"
          : "Inquiries are not open yet. You can copy or save the worksheet."}
      </p>
    </aside>
  );
}
