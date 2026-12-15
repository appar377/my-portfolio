import { redirect } from "next/navigation";
import { setPageLocale, type LocalePageProps } from "@/i18n/page-locale";

// Retain the locale and keep unpublished material out of the response.
export default async function Unlisted({ params }: LocalePageProps) {
  const locale = await setPageLocale(params);
  redirect(`/${locale}/creations`);
}
