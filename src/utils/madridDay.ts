/** Today in Spain (yyyy-mm-dd), the day the statistics go by */
export const madridDay = (at: number = Date.now()): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid", year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
