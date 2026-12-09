"use client";

import { RouteError } from "@/components/route-error";

/** Ochiq sahifalar va kirish sahifalari uchun umumiy xato chegarasi. */
export default function LocaleError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="main" className="flex w-full flex-1 flex-col">
      <RouteError error={error} retry={retry} scope="site" />
    </main>
  );
}
