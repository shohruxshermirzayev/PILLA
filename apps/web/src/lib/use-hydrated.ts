"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => undefined;

/**
 * Sahifa brauzerda "jonlanganmi" (React ulangan). Oqim bilan keladigan sahifalarda (hisob, Admin) forma
 * ko'rinib, skript hali ulanmagan paytda bosilgan tugma oddiy forma yuborishiga olib keladi; bunday sahifalar
 * JavaScript'siz baribir ko'rinmaydi, shuning uchun tugma jonlangunga qadar o'chiq turadi.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
