> **ESKIRGAN (1-versiya).** Bu hujjat 2-versiya spetsifikatsiya bilan almashtirilgan va tarix sifatida saqlanadi. Amaldagi hujjat: [SCIENTIFIC_RESEARCH_METHODOLOGY.md](../SCIENTIFIC_RESEARCH_METHODOLOGY.md). Farqlar: [REQUIREMENTS_ALIGNMENT_AUDIT.md](../REQUIREMENTS_ALIGNMENT_AUDIT.md).

# 15. Tadqiqot ma'lumotlari va analitika

## 1. Maqsad va chegara

Bu hujjat platforma tadqiqot uchun **qanday ma'lumot to'plashi va berishi**ni belgilaydi. U **tadqiqot metodikasini belgilamaydi**: mavzu, gipotezalar, eksperiment dizayni va statistik usullar tadqiqotchi va uning ilmiy maslahatchisi tomonidan aniqlanadi (O-01, O-02).

Shu sababli hujjat ikki qismga bo'linadi:

- **Hozir qaror qilingan:** ma'lumot qatlamlari, versiyalash, guruhlar modeli, psevdonimlashtirish, eksport, sifat nazorati. Bular har qanday dizaynga kerak.
- **Ochiq:** aniq ko'rsatkichlar va statistik usullar (9-bo'lim).

Tasdiqlangan qarorlar: tadqiqot barcha foydalanuvchilarni qamraydi; asosiy guruhlash universitet bo'yicha (D-02).

## 2. To'rt qatlam **[T]**

| Qatlam | Nima | Jadvallar | Xususiyati |
|---|---|---|---|
| 0. Xom voqealar | Foydalanuvchi har bir harakati | `activity_events` | Faqat qo'shiladi; hech qachon o'zgarmaydi |
| 1. Baholash natijalari | Urinishlar, javoblar, rubrika baholari | `attempts`, `attempt_answers`, `rubric_scores` | Vosita versiyasiga bog'langan |
| 2. Hisoblangan ko'rsatkichlar | Qatlam 0 va 1 dan hisoblangan qiymatlar | `indicator_values` | Hisoblash versiyasi bilan; qayta hisoblanadi |
| 3. Hisobot va eksport | Tadqiqotchiga berilgan fayllar | `research_exports` | Filtrlari, versiyasi va nazorat yig'indisi bilan qayd etiladi |

Qoida: yuqori qatlam har doim quyi qatlamdan qayta hosil qilinishi mumkin. Ko'rsatkich formulasi o'zgarsa, xom ma'lumot o'zgarmaydi; faqat yangi versiya bilan qayta hisoblanadi.

### Voqealar ro'yxati (asosiylari)

| Voqea | Qachon |
|---|---|
| `account.registered`, `account.verified` | Ro'yxat va tasdiq |
| `session.started` | Kirish |
| `lesson.opened`, `lesson.layer_completed`, `lesson.completed` | Dars bilan ishlash |
| `exercise.answered` | Mashq javobi |
| `attempt.started`, `attempt.submitted`, `attempt.graded` | Baholash |
| `project.created`, `project.version_added`, `project.submitted`, `project.published` | Loyiha |
| `project.downloaded`, `project.commented` | Loyiha bilan o'zaro ta'sir |
| `diary.entry_added` | Kundalik |
| `submission.submitted`, `submission.reviewed` | Amaliy topshiriq |
| `portfolio.item_validated` | Portfolio |
| `video.uploaded`, `feedback.given` | Video va fikr |
| `stage.advanced` | Bosqich |
| `message.sent` | Chat (faqat fakt; matn voqeada saqlanmaydi) |

Har bir voqeada: foydalanuvchi, seans, vaqt (server), obyekt, qo'shimcha ma'lumot, ilova versiyasi.

## 3. O'lchov nuqtalari va vositalar

- **O'lchov nuqtasi:** tadqiqotdagi o'lchov vaqti. Standart: boshlang'ich, oraliq, yakuniy. Soni va nomlari tadqiqotga qarab o'zgaradi.
- **Baholash oynasi:** vosita versiyasini ma'lum muddatga, ma'lum guruhlarga ochadi va o'lchov nuqtasiga bog'laydi.
- **Bir xil vosita kafolati:** boshlang'ich va yakuniy o'lchov o'sha vosita versiyasini ishlatganini tizim ko'rsatadi. Boshqa versiya yoki parallel variant ishlatilsa, bu eksportda aniq belgilanadi.
- **Ro'yxatdan o'tishdagi diagnostika:** har bir yangi foydalanuvchining birinchi diagnostik urinishi avtomatik "boshlang'ich" deb belgilanadi, shunda tadqiqot keyin yaratilsa ham boshlang'ich ma'lumot bor.
- **O'qish joyi nusxasi:** har bir urinishda foydalanuvchining o'sha paytdagi universiteti, fakulteti, yo'nalishi, kursi, guruhi va bosqichi saqlanadi. Talaba keyin kursini o'zgartirsa ham eski natija to'g'ri guruhda qoladi.

## 4. Guruhlar **[C]**

Eksperiment dizayni hali noma'lum bo'lgani uchun guruhlar modeli moslashuvchan.

| Xususiyat | Tavsif |
|---|---|
| Qoida bo'yicha guruh | Universitet, fakultet, yo'nalish, kurs, guruh, ro'yxatdan o'tgan sana bo'yicha |
| Qo'lda guruh | Admin foydalanuvchilarni tanlaydi yoki ro'yxat yuklaydi |
| Muzlatish | Guruh tarkibi tadqiqot boshlanganda qayd etiladi; keyingi o'zgarishlar tarixda |
| Guruh turi | Erkin belgi: tajriba, nazorat, taqqoslash va h.k. |
| Kirish rejimi | `full` — platformadan to'liq foydalanadi; `assessment_only` — faqat baholashlarni topshiradi |

`assessment_only` rejimi nazorat guruhi uchun: bu guruh a'zolari platformada o'qimaydi, faqat boshlang'ich va yakuniy testni topshiradi. Agar tadqiqot dizayni nazorat guruhini talab qilmasa, bu rejim ishlatilmaydi.

**Standart ko'rinish:** hech qanday tadqiqot sozlanmagan bo'lsa ham, barcha hisobotlar universitet bo'yicha guruhlanadi (D-02).

Qo'llab-quvvatlanadigan dizaynlar:

| Dizayn | Qanday sozlanadi |
|---|---|
| Bitta guruh, oldin va keyin | Bitta guruh, ikkita o'lchov nuqtasi |
| Tajriba va nazorat guruhlari | Ikki guruh: `full` va `assessment_only` |
| Universitetlararo taqqoslash | Har bir universitet alohida guruh |
| Uzoq muddatli kuzatuv | Bitta guruh, ko'p o'lchov nuqtasi |

## 5. Ko'rsatkichlar va hisoblash versiyalari

Har bir ko'rsatkichning **ta'rifi** bor: kodi, nomi, tavsifi, hisoblash qoidasi va **versiyasi**. Har bir hisoblangan qiymat qaysi versiya bilan hisoblanganini saqlaydi.

### Har qanday dizaynga kerak bo'ladigan asosiy ko'rsatkichlar **[C]**

| Kod | Ko'rsatkich | Manba |
|---|---|---|
| `ASM_SCORE` | Baholashdagi natija (foiz) | `attempts` |
| `ASM_GAIN` | Yakuniy va boshlang'ich natija farqi | `attempts` |
| `CMP_LEVEL` | Kompetensiya bo'yicha daraja | `attempt_answers`, `rubric_scores`, `competency_links` |
| `LSN_COMPLETION` | Tugatilgan asosiy darslar ulushi | `lesson_progress` |
| `TIME_ON_TASK` | O'qishga sarflangan vaqt | `activity_events` |
| `ACTIVE_DAYS` | Faol kunlar soni | `activity_events` |
| `PRJ_COUNT` | Tasdiqlangan loyihalar soni | `projects` |
| `PRA_EVIDENCE` | Tasdiqlangan portfolio dalillari soni | `portfolio_items` |
| `STAGE` | Erishilgan bosqich va unga ketgan vaqt | `stage_transitions` |

### Tadqiqotga xos ko'rsatkichlar **[?]** O-01

Pedagogik kompetensiya ko'rsatkichlarining aniq tarkibi, vaznlari va shkalalari dissertatsiya mavzusi va kompetensiyalar ro'yxati (O-06) ma'lum bo'lgach yoziladi. Yangi ko'rsatkich qo'shish kichik va ajratilgan kod o'zgarishini talab qiladi: har bir ko'rsatkich alohida, testlangan hisoblash funksiyasi.

## 6. Psevdonimlashtirish va eksport

### 6.1. Psevdonim

- Har bir tadqiqotda har bir foydalanuvchiga tasodifiy kod beriladi (`P-7K3QX9`).
- Kod va foydalanuvchi mosligi alohida, kirish cheklangan jadvalda saqlanadi.
- Turli tadqiqotlarda bir foydalanuvchining kodi har xil.
- Bir tadqiqot ichida kod doimiy: boshlang'ich va yakuniy natija bog'lanadi.

### 6.2. Eksportda nima bor va nima yo'q

| Standart holatda bor | Hech qachon yo'q |
|---|---|
| Psevdonim kodi | Ism, familiya, otasining ismi |
| Universitet, fakultet, yo'nalish, kurs | Telefon, username |
| Guruh nomi (ixtiyoriy; kichik guruhlarda o'chiriladi) | Tug'ilgan sana (o'rniga yosh oralig'i) |
| Bosqich | Tug'ilgan joy |
| Natijalar, ko'rsatkichlar, vaqtlar | Erkin matnli javoblar (alohida so'ralmasa) |
| Sifat belgilari | IP manzil, qurilma ma'lumoti |

Kichik guruh himoyasi: guruhda 5 kishidan kam bo'lsa, guruh nomi eksportda yashiriladi, chunki u odamni tanib olish imkonini beradi. **[C]**

Shaxsi ko'rsatilgan eksport ham mumkin, lekin alohida tasdiq va parolni qayta kiritishni talab qiladi va auditda belgilanadi.

### 6.3. Ma'lumot to'plamlari

| To'plam | Bir qator nimani bildiradi |
|---|---|
| Ishtirokchilar | Bir foydalanuvchi: guruh, o'qish joyi, bosqich |
| Urinishlar | Bir urinish: vosita, versiya, o'lchov nuqtasi, natija, vaqt |
| Javoblar | Bir savolga bir javob: to'g'riligi, ball, sarflangan vaqt |
| Juft natijalar | Bir foydalanuvchi: boshlang'ich va yakuniy natija yonma-yon |
| Ko'rsatkichlar | Bir foydalanuvchi va o'lchov nuqtasi: barcha ko'rsatkichlar |
| Faollik | Bir foydalanuvchi va kun: voqealar soni, vaqt |
| Rubrika baholari | Bir mezon bo'yicha bir baho |
| Voqealar | Xom voqealar (katta hajm) |

### 6.4. Format

- **CSV:** UTF-8, BOM bilan (Excel o'zbek va kirill harflarini to'g'ri ochishi uchun), ajratuvchi sozlanadi.
- **Excel:** har bir to'plam alohida varaqda; birinchi varaq — tavsif.
- Har bir eksport bilan **kodlar kitobi** beriladi: har bir ustun nomi, ma'nosi, turi, mumkin qiymatlari.
- Ustun nomlari ingliz tilida va barqaror; tavsiflar tanlangan tilda.

### 6.5. Eksport qaydi

Har bir eksport uchun saqlanadi: kim, qachon, qaysi to'plam, qaysi filtrlar, psevdonimlashtirilganmi, hisoblash versiyasi, qatorlar soni, fayl nazorat yig'indisi. Fayl 90 kun saqlanadi; qayd doimiy.

## 7. Ma'lumot sifati **[T]**

| Nazorat | Qanday |
|---|---|
| Vaqt | Barcha vaqtlar server soatidan; mijoz vaqti faqat qo'shimcha sifatida |
| Takroriy hisob | Telefon va Telegram hisobi yagona |
| Test hisoblari | `is_test_account` belgisi; standart holatda eksportdan chiqariladi |
| Juda tez urinish | Savolga o'rtacha vaqt chegaradan past bo'lsa belgilanadi |
| To'liq bo'lmagan urinish | Topshirilmagan urinishlar alohida belgilanadi |
| Juftsiz natija | Boshlang'ichi bor, yakuniysi yo'q (yoki aksincha) foydalanuvchilar ro'yxati |
| Bir vaqtda ikki urinish | Tizim ruxsat bermaydi |
| Qo'lda baholash | Baholovchi va vaqti saqlanadi; baho o'zgarsa eski qiymat tarixda qoladi |
| Qo'lda belgi | Admin istalgan yozuvni izoh bilan "shubhali" deb belgilaydi |

Belgilangan yozuvlar o'chirilmaydi. Eksportda ular filtr orqali chiqariladi yoki belgi ustuni bilan qoldiriladi; qaror tadqiqotchida.

## 8. Rozilik **[T]**

| Qoida | Tavsif |
|---|---|
| Qachon | Ro'yxatdan o'tishda, alohida belgi bilan |
| Nima | Ma'lumotning ilmiy tadqiqotda psevdonim ostida ishlatilishi |
| Versiya | Matn o'zgarsa qayta rozilik so'raladi |
| Qaytarib olish | Sozlamalarda; shundan keyin foydalanuvchi yangi eksportlarga kirmaydi |
| Oldingi eksportlar | Qaytarib olishdan oldin berilgan eksportlarga ta'sir qilmaydi; bu rozilik matnida aytiladi |
| Platformadan foydalanish | Rozilik qaytarib olinsa ham foydalanuvchi platformada qoladi **[C]** |
| Voyaga yetmaganlar | **[?]** O-09 |

Rozilik matnining qoralamasi tayyorlanadi; yakuniy matnni mijoz va huquqshunos tasdiqlaydi (O-07). Ko'p universitetlarda inson ishtirokidagi tadqiqot uchun etika kengashi ruxsati talab qilinadi; buni mijoz aniqlaydi.

## 9. Statistik usullar **[?]**

Platforma **tavsifiy statistikani** o'zi ko'rsatadi:

| Ko'rsatkich | Qayerda |
|---|---|
| Soni, o'rtacha, mediana, standart og'ish, eng kichik, eng katta | Har bir taqqoslash jadvalida |
| Taqsimot (gistogramma, quti diagrammasi) | Guruh va o'lchov nuqtasi bo'yicha |
| Oldin va keyin farqi | Juft natijalar bo'yicha |
| Qamrov | Topshirganlar ulushi |
| Savol tahlili | To'g'ri javoblar ulushi (qiyinlik) |

**Xulosa chiqaruvchi statistika** (gipotezani tekshirish, ta'sir kattaligi, vosita ishonchliligi) uchun qaror kutilmoqda:

| Variant | Afzalligi | Kamchiligi |
|---|---|---|
| A. Faqat eksport; hisob SPSS, R yoki JASP da | Usul tadqiqotchi nazoratida; dissertatsiya uchun odatiy yo'l; platformada xato xavfi yo'q | Tashqi dastur kerak |
| B. Platformada tayyor testlar | Qulay | Usulni tadqiqotchi tasdiqlashi shart; noto'g'ri tanlangan test noto'g'ri xulosa beradi |

Tavsiya: **A dan boshlash**. Usullar tasdiqlangach (O-01, O-02), eng ko'p ishlatiladiganlari platformaga qo'shiladi.

## 10. Takrorlanuvchanlik **[T]**

Bir xil savolga bir xil javob olinishini ta'minlaydigan mexanizmlar:

1. Xom ma'lumot o'zgarmaydi.
2. Baholash vositalari, rubrikalar, kompetensiyalar ramkasi va bosqich mezonlari versiyalanadi.
3. Har bir ko'rsatkich qiymati hisoblash versiyasini saqlaydi.
4. Eksport filtrlari saqlanadi; "shu eksportni qayta yaratish" tugmasi bor.
5. Eksport fayli nazorat yig'indisiga ega.
6. Ko'rsatkich hisoblash funksiyalari namuna ma'lumotda avtomatik testlanadi.

## 11. Metodologik cheklovlar

Platforma hal qila olmaydigan, tadqiqotchi hisobga olishi kerak bo'lgan narsalar:

| Cheklov | Izoh |
|---|---|
| O'z-o'zini tanlash | Platformaga o'zi xohlab kirganlar tasodifiy tanlanma emas |
| Nazorat guruhi | Hamma platformadan foydalansa, nazorat guruhi yo'q; `assessment_only` rejimi yoki boshqa dizayn kerak |
| Tashlab ketish | Yakuniy o'lchovgacha yetmaganlar natijani siljitadi; platforma ularni ko'rsatadi, lekin sababini bilmaydi |
| Test sharoiti | Onlayn testda yordam olish mumkin; nazorat ostidagi topshirish tashkiliy masala |
| Qayta test ta'siri | Bir xil vosita ikki marta topshirilsa, savollar eslab qolinadi; parallel variant kerak bo'lishi mumkin |
| Universitetlar teng emas | Universitetlar bo'yicha taqqoslashda boshlang'ich daraja farqi hisobga olinishi kerak |
