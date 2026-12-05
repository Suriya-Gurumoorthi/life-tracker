import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

/**
 * Locale comes from a cookie (no locale in URLs). English ships today; adding
 * Tamil or Hindi = adding messages/ta.json or messages/hi.json.
 */
export const LOCALES = ["en"] as const;
export type Locale = (typeof LOCALES)[number];

export default getRequestConfig(async () => {
  const store = await cookies();
  const wanted = store.get("locale")?.value as Locale | undefined;
  const locale: Locale = wanted && (LOCALES as readonly string[]).includes(wanted) ? wanted : "en";
  return {
    locale,
    timeZone: "Asia/Kolkata",
    messages: (await import(`../../messages/${locale}.json`)).default,
  };
});
