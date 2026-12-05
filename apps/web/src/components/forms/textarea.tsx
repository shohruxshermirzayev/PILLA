"use client";

import { type ComponentPropsWithRef, useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** Serverda va gidratatsiya paytida `false`, gidratatsiyadan keyin `true`. */
export function useHydrated(): boolean {
  return useSyncExternalStore(noSubscribe, () => true, () => false);
}

/**
 * Matn maydoni: gidratatsiya tugaguncha faqat o'qiladi.
 *
 * React gidratatsiyada `textarea` qiymatini qayta o'rnatadi. Sahifa ochilishi bilan (gidratatsiyadan oldin) yozilgan
 * matn yo'qoladi yoki eski matn bilan qo'shilib ketadi — sekin qurilmada va CI'da takrorlangan (protsessor 8 marta
 * sekinlashtirilganda 5 urinishdan 5 tasida). `input` maydonlarida bu muammo yo'q. Hamma modullar shu komponentni
 * ishlatadi; xulq boshqa jihatdan oddiy `textarea` bilan bir xil.
 */
export function Textarea({ readOnly, ...props }: ComponentPropsWithRef<"textarea">) {
  const hydrated = useHydrated();
  return <textarea {...props} readOnly={readOnly || !hydrated} />;
}
