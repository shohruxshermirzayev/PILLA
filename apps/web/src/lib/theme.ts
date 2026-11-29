/** Mavzu tanlovi: tizim sozlamasi, yorug' yoki qorong'i (docs/11-dizayn-tizimi.md §3.3). */
export type Theme = "system" | "light" | "dark";

export const THEMES: readonly Theme[] = ["system", "light", "dark"];

export const THEME_STORAGE_KEY = "pilla-theme";

/**
 * Sahifa chizilishidan oldin ishlaydigan skript: saqlangan mavzuni <html> ga
 * qo'yadi, shunda sahifa noto'g'ri mavzuda miltillab ochilmaydi.
 * "Tizim" tanlovida atribut qo'yilmaydi; rangni CSS media so'rovi belgilaydi.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)});if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t}}catch(e){}})()`;
