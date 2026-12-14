// Locale, options and timezone are all pinned so the server and client
// render identical strings — otherwise hydration mismatches occur when the
// runtimes disagree (Node default locale vs browser locale, UTC vs local).
export const formatDate = (date: Date): string =>
  date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
