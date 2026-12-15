import type { Locale } from "@/i18n/routing";
import { stages, quality } from "@/content/studio";
import { brandCopy } from "@/content/brand";

export default function WorkProcess({ locale }: { locale: Locale }) {
  const policy = quality[locale];
  return (
    <section className="process section page-width" id="development-approach" aria-labelledby="process-title">
      <p className="kicker">Process</p>
      <h2 id="process-title">{brandCopy[locale].process}</h2>
      <ol className="process-grid">
        {stages.map(({ title, body }, index) => (
          <li key={title.en}>
            <span className="step" aria-hidden="true">0{index + 1}</span>
            <h3>{title[locale]}</h3>
            <p>{body[locale]}</p>
          </li>
        ))}
      </ol>
      <div className="quality">
        <h3>{policy.title}</h3>
        <p>{policy.body}</p>
      </div>
    </section>
  );
}
