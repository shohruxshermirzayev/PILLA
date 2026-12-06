/** Bosh sahifadagi modul kartochkasi havolasining nomi: modul nomi bilan boshlanadi (keyin holat qatori bo'lishi mumkin). */
export const moduleCardName = (name: string): RegExp => new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
