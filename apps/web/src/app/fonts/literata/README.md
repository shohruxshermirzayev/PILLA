# Literata

- Manba: Google Fonts repozitoriysi, `ofl/literata/Literata[opsz,wght].ttf` va `Literata-Italic[opsz,wght].ttf`.
- Litsenziya: SIL Open Font License 1.1 — `OFL.txt` (fayllar bilan birga tarqatilishi shart).
- Mualliflar: The Literata Project Authors (https://github.com/googlefonts/literata).

Avvalgi `next/font/google` bilan bir xil ko'rinish uchun (`subset.py`, fontTools 4.55.3):
- optik o'lcham (`opsz`) o'qi standart qiymatga (12) mahkamlangan, og'irlik (`wght` 200–900) o'qi qolgan;
- belgilar Google'ning "latin", "cyrillic", "cyrillic-ext" to'plamlariga qisqartirilgan; WOFF2.

Shrift `next/font/local` orqali ulanadi (`src/app/[locale]/layout.tsx`): yig'ish internetga bog'liq emas.

Ma'lum cheklov (asl shriftning o'zida): o'zbek kirillidagi Ҳ/ҳ (U+04B2/U+04B3) yo'q — bu harf zaxira shriftda
chiziladi (avval Google Fonts'dan yuklanganda ham shunday edi). қ, ғ, ў bor.
