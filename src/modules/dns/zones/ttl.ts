import { englishTranslations } from "@/i18n/translate";

export function getTTLLabel(seconds: number, t = englishTranslations): string {
  if (seconds < 60) return t("dns.ttlSeconds", { count: seconds });
  if (seconds < 3600) return t("dns.ttlMinutes", { count: seconds / 60 });
  if (seconds < 86400) return t("dns.ttlHours", { count: seconds / 3600 });
  return t("dns.ttlDays", { count: seconds / 86400 });
}
