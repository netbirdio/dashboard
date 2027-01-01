import { defaultLocale } from "./locales";

export function getCountryName(
  code: string,
  fallback: string,
  locale: string,
): string {
  if (locale === defaultLocale || typeof Intl.DisplayNames === "undefined")
    return fallback;
  if (!/^[a-z]{2}$/i.test(code)) return fallback;
  return (
    new Intl.DisplayNames([locale], { type: "region", fallback: "none" }).of(
      code.toUpperCase(),
    ) ?? fallback
  );
}
