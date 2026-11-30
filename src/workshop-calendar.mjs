export const workshopDate = (date) => date.toISOString().slice(0, 10);
export function shiftWorkshopDay(day, offset) {
  const date = new Date(day + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + offset);
  return workshopDate(date);
}
export function calendarMonth(month, offset = 0) {
  const first = new Date(month + "-01T12:00:00Z");
  first.setUTCMonth(first.getUTCMonth() + offset);
  const key = workshopDate(first).slice(0, 7);
  const start = shiftWorkshopDay(key + "-01", -((first.getUTCDay() + 6) % 7));
  return {
    key,
    label: new Intl.DateTimeFormat("es-MX", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(first),
    days: Array.from({ length: 42 }, (_, i) => shiftWorkshopDay(start, i)),
  };
}
