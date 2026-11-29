import type messages from "../../messages/uz.json";
import type { routing } from "./routing";

// Tarjima kalitlari va til kodi tur darajasida tekshiriladi:
// mavjud bo'lmagan kalit yoki til yig'ish paytida xato beradi.
// O'zbekcha fayl manba hisoblanadi (docs/12-lokalizatsiya.md §8).
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
