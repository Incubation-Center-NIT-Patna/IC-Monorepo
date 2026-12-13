const KOLKATA_DATE_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getKolkataDateString(date: Date = new Date()): string {
  return KOLKATA_DATE_FORMATTER.format(date);
}
