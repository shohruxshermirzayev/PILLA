/**
 * Storage'ga uzatiladigan `Range`: faqat bitta oraliq — `bytes=100-`, `bytes=100-199` yoki oxiri `bytes=-500`.
 * Bo'sh (`bytes=-`), bir nechta oraliq yoki boshqa birlik — null (to'liq fayl beriladi; HTTP buni ruxsat etadi).
 */
export function forwardableRange(range: string | null): string | null {
  return range && /^bytes=(\d+-\d*|-\d+)$/.test(range) ? range : null;
}

/** Oraliqli javobdan brauzerga uzatiladigan sarlavhalar (uzunlik, oraliq, versiya). */
export function rangeHeaders(upstream: Response): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const name of ["content-length", "content-range", "etag", "last-modified"]) {
    const value = upstream.headers.get(name);
    if (value) headers[name] = value;
  }
  return headers;
}
