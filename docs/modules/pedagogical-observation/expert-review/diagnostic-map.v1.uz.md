# Diagnostik kuzatuv xaritasi — Darsni kuzatish diagnostik xaritasi (v1)

> **QORALAMA — tasdiqlangan ilmiy-metodik material emas.** Sunʼiy intellekt yordamida tayyorlangan; ekspert-metodist koʻrigi va Admin tasdigʻigacha ilovada hech bir dars bu mazmun bilan eʼlon qilinmaydi.

Manba: `supabase/content/pedagogical-observation/diagnostic-map.v1.json` (sha256 36e4dcdc02d0837c…); bu fayl `build-review-doc.mjs` bilan yaratilgan, qoʻlda tahrirlanmaydi.

## Talabaga koʻrsatiladigan kirish matni

Namuna darsni koʻrish davomida muhim lahzalarni vaqt belgisi bilan qayd eting. Har bir boʻlimda koʻrsatkichlarni belgilang: kuzatildi, qisman, kuzatilmadi yoki tegishli emas. «Qisman» — koʻrsatkichning faqat bir qismi bajarilgan yoki u faqat ayrim lahzalarda kuzatilgan. Bosqich darsda umuman boʻlmagan boʻlsa, boʻlimda «Bu bosqich darsda boʻlmadi» belgisini qoʻying va sababini yozing. Har bir xulosangizni vaqt belgili qaydga bogʻlang va «yaxshi» yoki «yomon» degan baho oʻrniga nima boʻlganini, bu nima uchun muhimligini va oʻquvchilar taʼlimiga qanday taʼsir qilganini yozing. Xaritani toʻldirish taxminan 45–60 daqiqa oladi (videoni koʻrish vaqtidan tashqari).

## 1. Dars maqsadi va kutilgan natijalar — `lesson_goal` (kuzatuv)

**Yoʻl-yoʻriq:** Oʻqituvchi dars maqsadini qanday eʼlon qilganini, kutilgan natija oʻquvchi harakatlarida qanday ifodalanganini va topshiriqlar shu maqsadga xizmat qilgan-qilmaganini kuzating.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `lesson_goal.goal_communicated` — Dars maqsadi oʻquvchilarga ularning yoshiga mos, tushunarli tilda aytildi yoki koʻrsatildi.
- `lesson_goal.goal_observable_outcome` — Kutilgan natija kuzatiladigan oʻquvchi harakati orqali ifodalangan (masalan, «soʻzlarni boʻgʻinlarga ajrata oladi», «matndan javobni topib oʻqiy oladi»).
- `lesson_goal.tasks_aligned_with_goal` — Darsdagi asosiy topshiriqlar eʼlon qilingan maqsadga erishishga yoʻnaltirilgan edi.
- `lesson_goal.goal_revisited` — Dars yakunida maqsadga qay darajada erishilgani oʻquvchilar bilan birga aniqlandi.

**Tahlil topshirigʻi:** Dars rejasidagi maqsadni darsda haqiqatda sodir boʻlgan ish bilan solishtiring: maqsad oʻquvchilarga qanday yetkazildi, qaysi topshiriq unga xizmat qildi va qaysi biri xizmat qilmadi? Maqsad ona tili darsining qaysi yoʻnalishiga (savod oʻrgatish, oʻqish, grammatika, imlo, nutq oʻstirish) tegishli ekanini koʻrsating va fikringizni vaqt belgisi bilan asoslang.

**Talablar:** tahlil majburiy, kamida 100 belgi; kamida 1 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 2. Tashkiliy qism va oldingi bilimlarni faollashtirish — `lesson_opening` (kuzatuv)

**Yoʻl-yoʻriq:** Darsning dastlabki daqiqalarida oʻquvchilar ishga qanchalik tez kirishganini va yangi mavzu oʻtilgan material (tovush, harf, soʻz, qoida) bilan qanday bogʻlanganini kuzating.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `lesson_opening.pupils_settled_quickly` — Oʻquvchilar darsga tez va xotirjam jalb etildi: ish joyi va oʻquv qurollari tayyor, diqqat oʻqituvchiga qaratildi.
- `lesson_opening.interest_hook` — Mavzuga qiziqish uygʻotuvchi kirish qoʻllandi (topishmoq, rasm, sheʼr parchasi, muammoli savol).
- `lesson_opening.prior_knowledge_linked` — Oʻtilgan material qisqa takrorlanib, yangi mavzuga mantiqiy bogʻlandi; bilimdagi boʻshliqlar aniqlandi.

**Tahlil topshirigʻi:** Kirish qismida oldingi bilimlar yangi mavzuni oʻzlashtirishga qanday zamin yaratganini (yoki yaratmaganini) dalil bilan tushuntiring.

**Talablar:** tahlil majburiy, kamida 80 belgi; kamida 1 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 3. Yangi mavzuning tushuntirilishi — `new_topic_explanation` (kuzatuv)

**Yoʻl-yoʻriq:** Yangi tushuncha yoki qoida qanday kiritilganiga eʼtibor bering: tayyor holda berildimi yoki til misollarini kuzatish orqali keltirib chiqarildimi, lingvistik maʼlumot toʻgʻri va yoshga moslashtirilganmi.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `new_topic_explanation.rule_from_examples` — Qoida yoki tushuncha til misollarini (soʻz, gap, matn) kuzatish va taqqoslash orqali oʻquvchilar bilan birga keltirib chiqarildi.
- `new_topic_explanation.linguistic_accuracy` — Lingvistik maʼlumot va atamalar toʻgʻri hamda yoshga moslashtirib berildi (masalan, «tovush» va «harf» tushunchalari farqlandi).
- `new_topic_explanation.visual_support` — Koʻrgazmali vositalar (harf kartochkalari, tovush-boʻgʻin sxemasi, jadval, rasm) tushuntirishni aniqlashtirdi.

**Tahlil topshirigʻi:** Tushuntirishning izchilligini tahlil qiling: oʻqituvchi qaysi qadamlar orqali yangi bilimga olib keldi va 6–11 yoshli bola uchun qaysi qadam eng qiyin boʻlishi mumkin edi? Fikringizni vaqt belgili ikki holat bilan asoslang.

**Talablar:** tahlil majburiy, kamida 120 belgi; kamida 2 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 4. Ona tiliga xos metod va topshiriqlar — `native_language_methods` (kuzatuv)

**Yoʻl-yoʻriq:** Usul va mashqlarning dars mazmuniga mosligini baholang: savod oʻrgatishda tovush tahlili va boʻgʻinlab oʻqish, oʻqish darsida matn ustida ishlash, grammatika va imloda kuzatish, taqqoslash va qoidani qoʻllash.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `native_language_methods.method_fits_content` — Tanlangan usul mazmun turiga mos keldi (masalan, harf oʻrgatishda avval tovush ajratildi, soʻng harf bilan belgilandi).
- `native_language_methods.vocabulary_work` — Notanish yoki yangi soʻzlar maʼnosi ustida maqsadli lugʻat ishi olib borildi (izohlash, rasm, gapda qoʻllash).
- `native_language_methods.reading_writing_practice` — Oʻqish texnikasi, husnixat yoki imlo koʻnikmasini mashq qildiruvchi topshiriq bajarildi (boʻgʻinlab yoki ifodali oʻqish, koʻchirib yozish, izohli diktant).
- `native_language_methods.purposeful_game` — Didaktik oʻyin yoki oʻyin elementi aniq taʼlimiy maqsadga xizmat qildi, shunchaki koʻngilochar emas edi.
- `native_language_methods.consolidation_practice` — Yangi bilimni mustahkamlash uchun qiyinligi ortib boruvchi mashqlar bajarildi (namuna boʻyicha, mustaqil, ijodiy).
- `native_language_methods.writing_hygiene` — Yozuv mashqida oʻtirish holati, ruchkani toʻgʻri ushlash va harf elementlarini toʻgʻri yozishga eʼtibor berildi (yozuv boʻlmagan darsda — «Tegishli emas»).

**Tahlil topshirigʻi:** Darsda qoʻllangan ona tiliga xos ikkita usul yoki mashqni tanlang. Har biri qaysi til koʻnikmasini (fonematik eshitish, oʻqish, lugʻat, imlo, grammatik tushuncha) rivojlantirganini va bu sinf uchun qanchalik samarali boʻlganini dalil bilan tahlil qiling.

**Talablar:** tahlil majburiy, kamida 120 belgi; kamida 2 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 5. Oʻquvchilarning nutqiy faoliyati — `pupil_speech` (kuzatuv)

**Yoʻl-yoʻriq:** Oʻquvchilar darsda qancha va qanday gapirganini kuzating: javoblarning toʻliqligi, bogʻlanishli nutq uchun imkoniyatlar va oʻqituvchi hamda oʻquvchi nutqining nisbati.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `pupil_speech.full_sentence_answers` — Oʻquvchilar bir soʻzli emas, toʻliq gap bilan javob berishga undaldi.
- `pupil_speech.coherent_speech_task` — Bogʻlanishli nutqni rivojlantiruvchi topshiriq berildi (rasm asosida hikoya tuzish, matnni qayta hikoyalash, reja asosida gapirish).
- `pupil_speech.pupil_talk_share` — Oʻquvchilar nutqi dars vaqtida oʻqituvchi nutqiga nisbatan sezilarli ulushni egalladi.

**Tahlil topshirigʻi:** Bir yoki ikki oʻquvchining nutqiy javobini vaqt belgisi bilan tavsiflang: gap tuzilishi, soʻz boyligi, talaffuz. Oʻqituvchi nutqni rivojlantirish uchun qanday imkoniyat yaratdi va qaysi imkoniyatni boy berdi?

**Talablar:** tahlil majburiy, kamida 100 belgi; kamida 2 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 6. Mustaqil va hamkorlikdagi ish — `independent_collaborative_work` (kuzatuv)

**Yoʻl-yoʻriq:** Oʻquvchilar mustaqil, juftlikda yoki guruhda ishlagan lahzalarni belgilang: yoʻriqnoma aniqligi, vazifalar taqsimoti va natijalar muhokamasi.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `independent_collaborative_work.clear_instructions` — Topshiriq yoʻriqnomasi qisqa va aniq berildi, zarur boʻlsa namuna koʻrsatildi.
- `independent_collaborative_work.structured_collaboration` — Juftlik yoki guruh ishida har bir oʻquvchining vazifasi belgilandi va barcha ishtirok etdi.
- `independent_collaborative_work.results_discussed` — Ish natijalari taqdim etildi va sinf bilan muhokama qilindi.

**Tahlil topshirigʻi:** Mustaqil yoki guruh ishi qaysi maqsadga xizmat qilganini va oʻquvchilar uni yordamisiz bajarishga tayyor boʻlgan-boʻlmaganini tahlil qiling. Ish shakli (yakka, juft, guruh) topshiriq mazmuniga mos keldimi?

**Talablar:** tahlil majburiy, kamida 80 belgi; kamida 1 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 7. Oʻquvchilar faolligi va ishtiroki — `pupil_engagement` (kuzatuv)

**Yoʻl-yoʻriq:** Dars davomida qaysi oʻquvchilar faol boʻlganini, sust oʻquvchilar jalb etilgan-etilmaganini va savollar fikrlashni talab qilgan-qilmaganini kuzating.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `pupil_engagement.broad_participation` — Javob berishga faqat bir necha faol oʻquvchi emas, sinfning koʻpchiligi, jumladan, sust oʻquvchilar ham jalb etildi.
- `pupil_engagement.thinking_questions` — Oʻquvchilar «Nima uchun?», «Qanday bilding?» kabi fikrlashni talab qiluvchi savollarga javob berdi.
- `pupil_engagement.pupil_initiative` — Oʻquvchilar oʻz savoli, misoli yoki fikri bilan tashabbus koʻrsatdi.

**Tahlil topshirigʻi:** Faollik dars bosqichlari boʻyicha qanday oʻzgarganini tasvirlang: qaysi lahzada faollik oshdi yoki pasaydi va buning pedagogik sababi nimada deb oʻylaysiz?

**Talablar:** tahlil majburiy, kamida 80 belgi; kamida 1 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 8. Oʻqituvchining pedagogik yondashuvi — `teacher_approach` (kuzatuv)

**Yoʻl-yoʻriq:** Oʻqituvchi 6–11 yoshli bolalarning yosh xususiyatlarini (diqqatning qisqa barqarorligi, harakatga ehtiyoj, koʻrgazmali-obrazli tafakkur), oʻquvchilar orasidagi farqlarni va sinf muhitini qanday hisobga olganini kuzating.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `teacher_approach.activity_variation` — Taxminan har 10–15 daqiqada faoliyat turi almashtirildi yoki harakatli daqiqa oʻtkazildi (jismoniy daqiqa, harakatli mashq, ish shaklini oʻzgartirish).
- `teacher_approach.differentiated_support` — Turli darajadagi oʻquvchilar uchun tabaqalashtirilgan topshiriq yoki individual yordam berildi.
- `teacher_approach.supportive_climate` — Xato javobdan keyin oʻquvchi kulgi yoki tanbehga uchramadi va boshqa oʻquvchilar ham javob berishda davom etdi.
- `teacher_approach.teacher_speech_model` — Oʻqituvchi nutqi aniq, sodda va adabiy til meʼyorlariga mos namuna boʻldi.

**Tahlil topshirigʻi:** Oʻqituvchining yosh xususiyatlari va oʻquvchilar orasidagi farqlarni hisobga olgan yoki hisobga olmagan ikki qarorini vaqt belgisi bilan tahlil qiling. Bu qarorlar qiynalayotgan va ilgʻor oʻquvchilarga qanday taʼsir qildi?

**Talablar:** tahlil majburiy, kamida 120 belgi; kamida 2 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 9. Vaqtni boshqarish — `time_management` (kuzatuv)

**Yoʻl-yoʻriq:** Vaqt belgili qaydlaringiz asosida dars bosqichlarining taxminiy vaqt chizigʻini tuzing va vaqt qayerda samarali, qayerda behuda sarflanganini aniqlang.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `time_management.stage_time_proportional` — Dars bosqichlariga ajratilgan vaqt ularning maqsadi va qiyinligiga mutanosib boʻldi (asosiy vaqt yangi bilim va mashqqa ketdi).
- `time_management.smooth_transitions` — Bosqichlar orasidagi oʻtishlar vaqt yoʻqotmasdan va mantiqiy bogʻlanib amalga oshirildi.
- `time_management.lesson_closure_on_time` — Yakuniy qism (xulosa, uy vazifasini tushuntirish) shoshilmasdan, qoʻngʻiroqdan oldin yakunlandi.

**Tahlil topshirigʻi:** Bosqichlar boʻyicha vaqt chizigʻini yozing (masalan: 00:00–03:10 tashkiliy qism; 03:10–09:40 takrorlash ...). Eng koʻp va eng kam vaqt olgan bosqichni koʻrsating va bu taqsimot dars maqsadiga mos kelgan-kelmaganini asoslang.

**Talablar:** tahlil majburiy, kamida 100 belgi; kamida 2 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 10. Baholash va qayta aloqa — `assessment_feedback` (kuzatuv)

**Yoʻl-yoʻriq:** Oʻqituvchi oʻquvchilar ishini qanday baholaganini, fikr-mulohazasi qanchalik aniq boʻlganini va xatolar bilan qanday ishlaganini kuzating.

**Koʻrsatkichlar (har biri: kuzatildi / qisman / kuzatilmadi / tegishli emas):**

- `assessment_feedback.understanding_checked` — Oʻqituvchi yangi materialni tushunganlikni dars davomida tekshirdi (masalan, savol, signal kartochkalari, qisqa topshiriq).
- `assessment_feedback.criteria_shared` — Topshiriq qanday mezon bilan baholanishi oʻquvchilarga oldindan, sodda tilda maʼlum qilindi.
- `assessment_feedback.specific_feedback` — Oʻqituvchining fikri aniq boʻldi: umumiy maqtov («Barakalla!») oʻrniga nima toʻgʻri va nimani tuzatish kerakligi aytildi.
- `assessment_feedback.errors_as_learning` — Talaffuz, oʻqish yoki imlo xatolari kamsitmasdan tuzatildi va butun sinf uchun oʻrganish imkoniyatiga aylantirildi.
- `assessment_feedback.self_peer_assessment` — Oʻquvchilar oʻz yoki sherigining ishini oddiy mezon yoki shartli belgi yordamida baholadi.

**Tahlil topshirigʻi:** Oʻqituvchi bergan bir qayta aloqa misolini (vaqt belgisi bilan) soʻzma-soʻz yoki mazmunan keltiring va u oʻquvchiga keyingi qadamni tushunishga yordam bergan-bermaganini tahlil qiling. Baholash dars maqsadiga bogʻlanganmi?

**Talablar:** tahlil majburiy, kamida 100 belgi; kamida 2 ta vaqt belgili qayd (dalil); «Bu bosqich darsda boʻlmadi» belgisi mumkin (≥ 40 belgili asoslash bilan).

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 11. Darsning kuchli tomonlari — `lesson_strengths` (yakuniy tahlil)

**Yoʻl-yoʻriq:** Kuzatuv boʻlimlaridagi belgi va qaydlaringizdan kelib chiqib, oʻquvchilar taʼlimiga eng koʻp hissa qoʻshgan amaliyotlarni ajrating.

**Tahlil topshirigʻi:** Darsning 2–3 ta kuchli tomonini yozing. Har biri uchun: qaysi kuzatuv boʻlimiga tegishli, qaysi lahzada (vaqt) koʻrindi va nima uchun aynan shu sinf va mavzu uchun pedagogik jihatdan samarali boʻldi. Umumiy maqtov emas, oʻquvchilar harakatida koʻringan natijani koʻrsating.

**Talablar:** tahlil majburiy, kamida 150 belgi; dalil-qayd talab qilinmaydi.

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 12. Metodik muammolar va takomillashtirish takliflari — `problems_and_improvements` (yakuniy tahlil)

**Yoʻl-yoʻriq:** Eng muhim 2–3 metodik muammoni tanlang va har biriga aniq, bajarsa boʻladigan taklif bering. Muammo shaxsga emas, pedagogik harakatga qaratilsin.

**Tahlil topshirigʻi:** Har bir muammo uchun quyidagi tartibda yozing: 1) nima kuzatildi (kuzatuv boʻlimlaridagi qaydingizning vaqt belgisi); 2) qaysi koʻrsatkich bilan bogʻliq; 3) ehtimoliy sababi; 4) oʻquvchilar taʼlimiga taʼsiri; 5) ona tili metodikasi va yosh xususiyatlariga tayangan muqobil harakat; 6) taklif amalga oshsa, qanday natija kutiladi.

**Talablar:** tahlil majburiy, kamida 300 belgi; dalil-qayd talab qilinmaydi.

**Ekspert izohi:** _(ekspert toʻldiradi)_

## 13. Umumiy pedagogik xulosa — `overall_conclusion` (yakuniy tahlil)

**Yoʻl-yoʻriq:** Butun kuzatuvni yakunlang: dars maqsadiga qay darajada erishildi va siz boʻlajak oʻqituvchi sifatida nimani oʻrgandingiz.

**Tahlil topshirigʻi:** Kuzatuv boʻlimlaridagi dalillarga tayanib, darsning maqsadga erishish darajasi haqida asoslangan umumiy xulosa yozing. Soʻng oʻz amaliyotingizga oʻtkazadigan bitta usulni va oʻzingiz rivojlantirishingiz kerak boʻlgan bitta kasbiy koʻnikmani koʻrsating.

**Talablar:** tahlil majburiy, kamida 200 belgi; dalil-qayd talab qilinmaydi.

**Ekspert izohi:** _(ekspert toʻldiradi)_

