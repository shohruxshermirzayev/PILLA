"use client";

import { RouteError } from "@/components/route-error";

/** Kirishli bo'limlar: navigatsiya joyida qoladi, faqat sahifa qismi xato xabariga almashadi. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <RouteError error={error} retry={retry} scope="app" />;
}
