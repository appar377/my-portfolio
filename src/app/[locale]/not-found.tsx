import Link from "next/link";
import { getLocale } from "next-intl/server";

export default async function NotFound() {
  const locale = await getLocale();
  const ja = locale === "ja";
  return (
    <div className="page-width inner-page not-found">
      <p className="kicker">404</p>
      <h1>{ja ? "ページが見つかりません。" : "Page not found."}</h1>
      <Link className="line-link" href={`/${locale}`}>
        {ja ? "ホームへ戻る" : "Back home"}
      </Link>
    </div>
  );
}
