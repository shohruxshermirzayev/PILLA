/** Bugungi sana Toshkent vaqti bo'yicha (`YYYY-MM-DD`). Server va brauzerda bir xil ishlaydi. */
export function todayInTashkent(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(now);
}
