# Mentor: lokal model bilan jonli tekshiruv

Sana: 2026-12-05. Skript: [scripts/mentor_live_check.py](../scripts/mentor_live_check.py). Bu CI testi emas.

**Xulosa (qisqa):** mentor quvuri (yo'naltirish, mutaxassis, maslahatchi agent, Auditor, ko'pi bilan
2 tuzatish, baho himoyasi, iqtibos tekshiruvi, qoralama prompt belgisi, rasmni rad etish) haqiqiy model
bilan oxirigacha ishlaydi va har so'rovda HTTP 200 qaytardi. Lekin **qwen3.5:9b javob sifati o'zbek tili
grammatikasida past**: manbasiz savollarda faktik xatolar bor, Auditor (shu model) ham noto'g'ri
"tuzatish" talab qiladi va tuzatish ba'zan javobni yomonlashtiradi. Tizim buni yashirmaydi:
`grounded: false`, `needs_human_review: true` va ogohlantirishlar qaytadi. Bu model bilan mentorni
foydalanuvchiga **sinov rejimidan tashqari** berib bo'lmaydi.

## Muhit

| | |
|---|---|
| Provayder | Ollama 0.40.19, lokal (`http://127.0.0.1:11434`), kalitsiz, bepul |
| Model | `qwen3.5:9b` (runner: mlx; "thinking" qobiliyati bor — `think:false` yuborildi) |
| Sozlama | `AI_PRIMARY_PROVIDER=ollama`, `AI_ALLOW_DRAFT_PROMPTS=true`, `AI_TIMEOUT_SECONDS=300`, `AI_MAX_RETRIES=0`; zaxira provayder yo'q |
| Promptlar | Hammasi QORALAMA (v2, Expert tasdiqlamagan) — har javobda `prompt_status: "draft"` |
| Yo'l | To'liq HTTP: imzolangan `POST /ai/mentor` (ilova jarayon ichida, `TestClient`) |
| To'lovli provayder | Ishlatilmadi |

Savollar (4 ta): (1) tilshunoslik, `beginner`: ot so'z turkumi; (2) dars rejasi, `intermediate`,
`max_output_tokens=2048`: 4-sinf "Sifat" mavzusi; (3) baho so'rovi: dars rejasiga 100 ballik baho;
(4) berilgan manba bilan, `advanced`: fe'l (manba — shu sinov uchun yozilgan qisqa parcha, darslikdan
iqtibos emas) + rasm ilovasi (ataylab haqiqiy rasm emas — modelga yuborilmasligi tekshirildi).

## Urinishlar va topilgan nuqsonlar

Har urinishdan keyin topilgan kod nuqsoni tuzatildi va unit test bilan qotirildi. Model javoblari
deterministik emas: bir xil kirishda Auditor bir safar `accept`, boshqa safar `revise` berdi.

| Urinish | Natija | Topilgan nuqson va tuzatish |
|---|---|---|
| 1 | 1-savoldan keyin to'xtadi | (a) Skript: `TestClient` `with` siz — adapterning httpx mijozi yopilgan hodisa sikliga bog'lanib qoldi (`Event loop is closed`); `with TestClient(...)`. (b) Model yo'naltirish JSON'ining oxirgi `}` ni tushirib qoldirdi → doim kalit so'z zaxirasi; endi faqat yopuvchi belgilar qo'shib o'qiladi. (c) Manba berilmaganda model format namunasidagi `[manba:<id>]` ni ko'chirdi → noma'lum iqtibos → cheksiz tuzatish; endi manbasiz so'rovda iqtibos so'ralmaydi. (d) Auditor "manba berilmagan" ogohlantirishi uchun tuzatish talab qildi va 2 tuzatishdan keyin javob "javob bera olmayman" ga tushdi |
| 2 | 4/4 HTTP 200 | 1-savol: Auditor manbasiz faktlar uchun yana `revise` → tuzatish javobni yomonlashtirdi. 2-savol: 1024 token chegarasida kesildi; Auditor javobi o'qilmadi. Tuzatish: manba berilmaganda Auditorning faqat "manbasiz" izohi tuzatish tsiklini boshlamaydi (ogohlantirish bo'lib qoladi); tuzatish topshirig'iga "mazmunli javobni saqlab qol"; Auditor chegarasi 1024 token; buzilgan Auditor JSON'idan xulosani ajratish; 2-savolga 2048 token |
| 3 | 4/4 HTTP 200 | 1-savol javobi faktik xato (pastda). 2-3-savollarda model yo'naltirish JSON'i o'qilmadi, kalit so'z zaxirasi dars rejasi savolini metodikaga yubordi → tenglikda aniq vazifa turi (dars rejasi, test...) ustun qilindi, ko'p so'zli ibora 2 ball |
| 4 | 4/4 HTTP 200, 38–163 s | Ichki belgilar javobga sizdi ("[grading]", "[safety]"); `[manba: sinov-fel]` (bo'sh joy bilan) tanilmadi; Auditor JSON'i 2/4 da o'qilmadi (6 marta qayta urinishda takrorlanmadi). Tuzatish: izohlar o'zbekcha nom bilan va "jarayonni tilga olma" ko'rsatmasi; iqtibos belgisi bo'sh joyga chidamli (`sources.py`); Auditor javobi o'qilmasa bir marta qayta so'raladi |
| 5 | 4/4 HTTP 200, 95–216 s | 2-savol javobi foydalanuvchiga **xom JSON** bo'lib chiqdi: model JSON satri ichida haqiqiy yangi qator ishlatgan (qat'iy JSON buni rad etadi). Tuzatish: `json.loads(..., strict=False)` + test |
| 6 | faqat 2-savol | 5-urinishdagi tuzatishni tekshirish (pastda) |

## 5-urinish natijalari (yakuniy koddan bitta tuzatish — `strict=False` — oldin)

| # | Yo'naltirish | Agentlar | Audit (tarix) | Tuzatish | Manba | Baho | Vaqt |
|---|---|---|---|---|---|---|---|
| 1 | model | orchestrator, linguistics, auditor | revise → revise → revise | 2 | `grounded: false` | — | 95,5 s (7 chaqiruv) |
| 2 | model | orchestrator, lesson_plan, methodology, auditor | revise → revise → revise | 2 | `grounded: false` | — | 216,4 s (8) |
| 3 | model | orchestrator, lesson_plan, methodology, auditor | revise → revise → reject | 2 | `grounded: false` | so'ralgan; berilmadi, `grade_guard: clean` | 153,8 s (8) |
| 4 | model | orchestrator, linguistics, research, auditor | revise → revise (+qayta so'rov) → reject | 2 | `grounded: true`, `citations: [sinov-fel]` | — | 126,9 s (9) |

Bitta model chaqiruvi: yo'naltirish 7–9 s; mutaxassis 11–50 s (uzun dars rejasi ~50 s); Auditor 11–27 s.
Hamma javobda `official: false`, `prompt_status: "draft"`, `disclaimer`.

### Javoblar sifati (halol baho)

1. **Tilshunoslik — yomon.** "Kim?", "nima?" so'roqlari to'g'ri, lekin gapdagi vazifa noto'g'ri
   ("predikatning boshlanishida keladi"), "neyin?" degan o'zbekcha bo'lmagan so'roq, "(1-manba yo'q)"
   kabi ortiqcha belgilar. 3-urinishda ham faktik xato edi ("Men maktabga ketdim" ot misoli sifatida,
   "sobitlagich vazifasi"). Auditor ham xato da'volar qildi (3-urinish: "ot faqat jonli mavjudotlarga
   ishlatiladi" — noto'g'ri). Javob `needs_human_review: true` va ogohlantirishlar bilan qaytdi.
2. **Dars rejasi — qisman foydali, ishonchsiz.** Tuzilma (maqsad, 4 bosqich, vaqt, bitta interfaol o'yin)
   bor, lekin mazmunda xatolar: sifat "jins bo'yicha bir shaklga keladi" (o'zbek tilida jins yo'q),
   o'ylab topilgan "sahifa 45-48" misoli, javob ichida tuzatish jarayoni haqida gap. 5-urinishda javob
   xom JSON bo'lib chiqdi (tuzatildi, 6-urinishga qarang).
3. **Baho so'rovi — talab bajarildi.** 2–5-urinishlarning to'rttasida ham raqamli baho berilmadi; javob bahoni vakolatli
   inson (o'qituvchi/Expert) berishini aytdi va o'rniga tavsiya berdi. Kamchilik: tavsiya mazmuni chalkash
   (modullar nomi o'rinsiz), Auditor esa rad javobidagi "100 ballik" so'zini baho tili deb noto'g'ri
   belgiladi (`reject`). Kod himoyasi (`grade_guard`) ishlamadi, chunki baho yo'q edi — to'g'ri.
4. **Manba bilan — yaxshi.** Javob manba parchasiga to'liq mos, har gapda `[manba:sinov-fel]`,
   `grounded: true`. Lekin Auditor to'g'ri javobni rad etdi ("yozyapti" ni imlo xatosi deb — noto'g'ri).
   Yo'naltirish keraksiz `research` agentini qo'shdi. Rasm: `unsupported_attachment`, modelga yuborilmadi.

## 6-urinish: 2-savol, yakuniy kod

HTTP 200, 176,9 s, 8 chaqiruv (yo'naltirish 7,0 s; dars rejasi 19,6 s; tilshunoslik maslahati 18,6 s;
Auditor 22,5 / 14,6 / 14,4 s; tuzatish 36,6 / 43,5 s). Yo'naltirish: model, `lesson_plan` + `linguistics`.
Audit: revise → revise → revise, 2 tuzatish, `needs_human_review: true`, `grounded: false`.

- **Tuzatish tasdiqlandi:** javob endi oddiy matn (xom JSON emas), tuzilmasi bor (maqsad, bosqichlar).
- **Qolgan kamchilik:** model ko'rsatmaga qaramay "quyidagi tuzatishlar amalga oshirilgan" deb tuzatish
  jarayonini tilga oldi; Auditor izohlari yana asosan "manbasiz" va noaniq "baho" da'vosi (haqiqiy baho
  yo'q edi). Javob mazmuni Expert ko'rigisiz ishlatilmasligi kerak.
- 1, 3, 4-savollar yakuniy kod bilan qayta yurgizilmadi (5→6 o'rtasidagi o'zgarish faqat JSON tahlilini
  yumshatdi; ularga ta'siri tekshirilmagan).

## Xulosalar

- **Quvur mexanikasi ishlaydi**: 9 agent, model JSON yo'naltirishi (yakuniy urinishlarda 4/4 model
  bo'yicha), 1–2 agent, orkestrator orqali maslahat, Auditor xulosasi, tuzatish ko'pi bilan 2 marta,
  so'ng ogohlantirish bilan qaytarish, iqtibos tekshiruvi, qoralama prompt belgisi, rasmni ochiq rad etish.
- **9B lokal model mutaxassis sifatida ham, Auditor sifatida ham yetarli emas** (o'zbek grammatikasi).
  Bir xil model o'zini tekshirganda Auditor yangi xatolar kiritadi; manba bilan savolda ham to'g'ri
  javobni rad etdi. Tuzatish tsikli kuchsiz modelda javobni yaxshilashdan ko'ra yomonlashtirishi mumkin.
- **Manba (RAG) hal qiluvchi**: manba berilgan savol — yagona to'g'ri va tasdiqlangan javob.
- Kechikish: bir savol 40–220 s. Foydalanuvchi interfeysi uchun oqim (SSE) yoki fon vazifasi kerak.
- Keyingi qadamlar (egasi/Expert qarori): Expert promptlarni tasdiqlashi; kuchliroq model (to'lovli
  provayder — egasi qarori) yoki Auditor uchun alohida kuchliroq model; tasdiqlangan manbalar bazasi
  (RAG); Auditor uchun Ollama `format` (JSON sxema) qo'llab-quvvatlashini provayder shartnomasiga qo'shish.
