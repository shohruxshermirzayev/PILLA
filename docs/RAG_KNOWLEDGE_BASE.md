# Bilim bazasi va RAG

Holat: loyiha (Phase 4). Talablar CONFIRMED, texnik yechimlar PROPOSED.

## 1. Manbalar

Ona tili darsliklari, o'qituvchi qo'llanmalari, ilmiy maqolalar, dissertatsiyalar, o'quv dasturlari, davlat ta'lim standartlari, BMBA ochiq materiallari, Milliy sertifikat spetsifikatsiyalari, tasdiqlangan pedagogik usullar, namunali dars materiallari, ekspert tasdiqlagan resurslar.

## 2. Manba qabul qilish oqimi

```
taklif qilingan → AI dastlabki tekshiruvi → Expert tekshiruvi → Admin nashri → bilim bazasida
                          ↓                       ↓                 ↓
                       rad etilgan            rad etilgan       rad etilgan
```

| Bosqich | Kim | Nima qiladi |
|---|---|---|
| Taklif | Admin, Expert, Student | Fayl yoki havola, bibliografik ma'lumot, mualliflik huquqi holati |
| AI tekshiruvi | Tizim | Turini aniqlash, takrorni topish, matn sifati, til |
| Expert tekshiruvi | Expert | Ilmiy va metodik yaroqlilik |
| Nashr | Admin | Yakuniy tasdiq |

Tasdiqlanmagan manba nufuzli bilim bazasiga kirmaydi. Mashina tarjimasi avtomatik ravishda tasdiqlangan manba bo'lmaydi.

## 3. Qayta ishlash

| Qadam | Yechim |
|---|---|
| Ingest | PDF, DOCX, PPTX, rasm; skanerlangan hujjat uchun OCR (o'zbek lotin va kirill) |
| Bo'laklash | Tuzilmani saqlab (bob, bo'lim, sahifa); har bir bo'lakda manba, sahifa, bo'lim, versiya |
| Embedding | Provayder qatlami orqali; model nomi va versiyasi bo'lak bilan saqlanadi |
| Saqlash | PostgreSQL `pgvector` (`kb_chunks.embedding`) + to'liq matnli indeks |
| Qidiruv | Gibrid: semantik + kalit so'z; faqat `published` manbalar; foydalanuvchi ruxsati va mualliflik cheklovi bo'yicha filtr |
| Versiyalash | Manba yangilansa yangi versiya; eski iqtiboslar eski versiyaga bog'liq qoladi |
| Takror | Fayl xeshi va matn o'xshashligi bo'yicha |

Ingest fon vazifasi sifatida ishlaydi.

## 4. Iqtibos qoidalari

- Imkon bo'lsa: sarlavha, muallif, sahifa, bo'lim, nashr ma'lumoti.
- Iqtibos faqat haqiqatan topilgan bo'lakdan olinadi; iqtibos, sahifa raqami yoki manba mazmuni to'qib chiqarilmaydi.
- Dalil topilmasa, javobda bu aniq aytiladi.
- Har bir AI javobi qaysi bo'laklardan foydalanganini saqlaydi (`kb_citations`).

## 5. Mualliflik huquqi

- Har bir manbada litsenziya holati: ochiq, litsenziyali, faqat ichki foydalanish.
- Litsenziyasiz manbaning to'liq matni foydalanuvchiga ko'rsatilmaydi; faqat qisqa iqtibos va havola.
- Talaba yuklagan materiallar uning roziligisiz umumiy bilim bazasiga kirmaydi.
