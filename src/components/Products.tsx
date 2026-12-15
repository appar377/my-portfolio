import Link from "next/link";
import Image from "next/image";
import type { Locale } from "@/i18n/routing";
import { studioProducts, productNotice } from "@/content/apps";
import { brandCopy } from "@/content/brand";

export function ProductArt({ id }: { id: string }) {
  return (
    <div className="product-art">
      <Image src={`/images/studio/${id}.svg`} width={560} height={320} alt="" unoptimized />
    </div>
  );
}

export default function Products({ locale, index = false }: { locale: Locale; index?: boolean }) {
  const ja = locale === "ja";
  const Heading = index ? "h2" : "h3";
  return (
    <section className="products">
      <div className="page-width section">
        {!index && (
          <div className="section-heading">
            <div>
              <p className="kicker">Products</p>
              <h2>{brandCopy[locale].products}</h2>
            </div>
            <Link className="text-link" href={`/${locale}/apps`}>{ja ? "プロダクト一覧" : "All products"}</Link>
          </div>
        )}
        <div className="product-grid">
          {studioProducts.map((product) => (
            <article key={product.id}>
              <Link href={`/${locale}/apps/${product.id}`} className="product-link" data-preview="">
                <ProductArt id={product.id} />
                <div className="product-caption">
                  <small>{productNotice(product, locale)}</small>
                  <Heading>{product.name[locale]}</Heading>
                  <p>{product.summary[locale]}</p>
                </div>
              </Link>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
