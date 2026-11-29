import {
  COMMON_RULES,
  EXAMPLE_PREFIX,
  addDataSheet,
  addGuideSheet,
  addValuesSheet,
  createWorkbook,
  planValueLists,
} from './excel.mjs';

const MODULES = ['P', 'I', 'L', 'A'];
const DIFFICULTY = ['oson', "o'rta", 'qiyin'];

/** Savol turlari: kodlar docs/06-modullar-spetsifikatsiyasi.md §1.3 dagi ro'yxatga mos. */
export const QUESTION_TYPES = [
  {
    code: 'bitta',
    title: "Bitta to'g'ri javob",
    variants: 'Javob variantlari (2 tadan 6 tagacha)',
    answer: "To'g'ri variant harfi: B",
    grading: 'Avtomatik',
  },
  {
    code: 'bir_nechta',
    title: "Bir nechta to'g'ri javob",
    variants: 'Javob variantlari (3 tadan 6 tagacha)',
    answer: "To'g'ri variantlar harflari vergul bilan: A,C",
    grading: 'Avtomatik, qisman ball bilan',
  },
  {
    code: 'togri_notogri',
    title: "To'g'ri yoki noto'g'ri",
    variants: "Bo'sh qoldiriladi",
    answer: "to'g'ri yoki noto'g'ri",
    grading: 'Avtomatik',
  },
  {
    code: 'moslashtirish',
    title: 'Moslashtirish',
    variants: "Har bir variantda bitta juftlik, tenglik belgisi bilan: kitob = ot",
    answer: "Bo'sh qoldiriladi (juftliklarning o'zi to'g'ri javob)",
    grading: 'Avtomatik',
  },
  {
    code: 'tartiblash',
    title: 'Tartiblash',
    variants: "Elementlar TO'G'RI tartibda yoziladi; tizim ularni o'zi aralashtiradi",
    answer: "Bo'sh qoldiriladi",
    grading: 'Avtomatik',
  },
  {
    code: 'bosh_joy',
    title: "Bo'sh joyni to'ldirish",
    variants: "Bo'sh qoldiriladi. Savol matnida bo'sh joy uchta tagchiziq bilan belgilanadi: ___",
    answer: "Qabul qilinadigan javoblar tik chiziq bilan: ga|ka. Bir nechta bo'sh joy bo'lsa nuqtali vergul bilan ajratiladi: ga;ni",
    grading: 'Avtomatik',
  },
  {
    code: 'qisqa_matn',
    title: 'Qisqa matn',
    variants: "Bo'sh qoldiriladi",
    answer: "Qabul qilinadigan javoblar tik chiziq bilan: kitob|Kitob. Bo'sh qoldirilsa qo'lda baholanadi",
    grading: "Avtomatik yoki qo'lda",
  },
  {
    code: 'insho',
    title: 'Insho',
    variants: "Bo'sh qoldiriladi",
    answer: "Bo'sh qoldiriladi; rubrika ustuniga rubrika kodi yoziladi",
    grading: "Qo'lda, rubrika bo'yicha",
  },
  {
    code: 'audio_javob',
    title: 'Audio javob',
    variants: "Bo'sh qoldiriladi",
    answer: "Bo'sh qoldiriladi; rubrika ustuniga rubrika kodi yoziladi",
    grading: "Qo'lda, rubrika bo'yicha",
  },
  {
    code: 'fayl',
    title: 'Fayl yuklash',
    variants: "Bo'sh qoldiriladi",
    answer: "Bo'sh qoldiriladi; rubrika ustuniga rubrika kodi yoziladi",
    grading: "Qo'lda, rubrika bo'yicha",
  },
  {
    code: 'shkala',
    title: "Shkala (so'rovnoma)",
    variants: "variant_A: eng past belgining nomi; variant_B: eng yuqori belgining nomi",
    answer: 'Shkala uzunligi: 5',
    grading: 'Baholanmaydi; tanlangan qiymat saqlanadi',
  },
];

// ---------------------------------------------------------------------------
// 01 — Kompetensiyalar
// ---------------------------------------------------------------------------

export async function buildCompetencies(path) {
  const wb = createWorkbook('PILLA — kompetensiyalar ramkasi');
  const lists = { daraja: ['soha', 'kompetensiya', "ko'rsatkich"] };
  const refs = planValueLists(lists);

  const columns = [
    {
      key: 'kod',
      width: 18,
      required: true,
      description: "Yagona kod. Daraja nuqtalar soni bilan ko'rinadi: K1 — soha, K1.2 — kompetensiya, K1.2.3 — ko'rsatkich.",
      example: 'K1.2.3',
    },
    {
      key: 'daraja',
      width: 16,
      required: true,
      list: 'daraja',
      description: "Ro'yxatdan tanlanadi: soha, kompetensiya yoki ko'rsatkich. Kod bilan mos bo'lishi kerak.",
      example: "ko'rsatkich",
    },
    {
      key: 'nomi',
      width: 46,
      required: true,
      description: "Qisqa nom. Foydalanuvchiga profil va hisobotlarda ko'rinadi.",
      example: 'Dars maqsadini belgilash',
    },
    {
      key: 'tavsif',
      width: 70,
      required: false,
      description: "To'liqroq tushuntirish: bu kompetensiya nimani anglatadi va qanday namoyon bo'ladi.",
      example: "Dars maqsadini o'lchanadigan natija shaklida ifodalaydi",
    },
    {
      key: 'eslatma',
      width: 36,
      required: false,
      description: "O'zingiz uchun eslatma. Platformaga o'tkazilmaydi.",
      example: '',
    },
  ];

  addGuideSheet(wb, {
    title: 'PILLA — kompetensiyalar ramkasi',
    purpose:
      "Bu faylga platformada o'lchanadigan barcha pedagogik kompetensiyalar yoziladi. Test savollari, amaliy topshiriqlar, rubrika mezonlari va portfolio dalillari shu ro'yxatdagi kodlarga bog'lanadi, shuning uchun bu fayl birinchi bo'lib to'ldiriladi.",
    steps: [
      '"Kompetensiyalar" varag\'ini oching.',
      "Avval sohalarni yozing (K1, K2, ...), keyin har bir soha ostidagi kompetensiyalarni (K1.1, K1.2, ...), keyin ko'rsatkichlarni (K1.1.1, ...).",
      "Har bir qatorda kod, daraja va nomni to'ldiring. Tavsif ixtiyoriy, lekin tavsiya etiladi.",
      "Tayyor faylni dasturchiga yuboring. Keyin o'zgartirish kiritsangiz, kodlarni o'zgartirmang: yangi qator qo'shing.",
    ],
    sheets: [{ name: 'Kompetensiyalar', columns }],
    rules: [
      ...COMMON_RULES,
      "Uch daraja shart emas: ko'rsatkichlarsiz, faqat soha va kompetensiya bilan ham bo'ladi.",
      "Ishlatila boshlangan kodni keyin boshqa ma'noga o'zgartirmang: eski natijalar o'sha kodga bog'langan bo'ladi.",
    ],
  });

  addDataSheet(
    wb,
    'Kompetensiyalar',
    columns,
    [
      { kod: `${EXAMPLE_PREFIX}-K1`, daraja: 'soha', nomi: 'Darsni rejalashtirish', tavsif: 'Namuna: soha nomi va qisqa tavsifi' },
      {
        kod: `${EXAMPLE_PREFIX}-K1.1`,
        daraja: 'kompetensiya',
        nomi: 'Dars maqsadini belgilash',
        tavsif: 'Namuna: soha ichidagi bitta kompetensiya',
      },
      {
        kod: `${EXAMPLE_PREFIX}-K1.1.1`,
        daraja: "ko'rsatkich",
        nomi: "Maqsadni o'lchanadigan shaklda yozadi",
        tavsif: "Namuna: kompetensiya qanday kuzatilishini ko'rsatadigan belgi",
      },
    ],
    refs,
  );

  addValuesSheet(wb, lists);
  await wb.xlsx.writeFile(path);
}

// ---------------------------------------------------------------------------
// 02 — Test savollari
// ---------------------------------------------------------------------------

export async function buildQuestions(path) {
  const wb = createWorkbook('PILLA — test savollari');
  const lists = {
    modul: MODULES,
    tur: QUESTION_TYPES.map((t) => t.code),
    qiyinlik: DIFFICULTY,
  };
  const refs = planValueLists(lists);

  const variantColumns = ['A', 'B', 'C', 'D', 'E', 'F'].map((letter) => ({
    key: `variant_${letter}`,
    width: 24,
    required: false,
    description: `${letter} varianti. Qanday to'ldirilishi savol turiga bog'liq ("Turlar" varag'iga qarang).`,
    example: letter === 'A' ? '1 ta' : '',
  }));

  const columns = [
    {
      key: 'kod',
      width: 18,
      required: true,
      description: 'Savolning yagona kodi. Tavsiya: dars kodi va tartib raqami.',
      example: 'L-01-03-Q01',
    },
    {
      key: 'modul',
      width: 9,
      required: true,
      list: 'modul',
      description: 'P — Pedagogik kuzatuv, I — Integratsiya, L — Lingvistika, A — Amaliyot.',
      example: 'L',
    },
    {
      key: 'tegishli',
      width: 20,
      required: true,
      description: 'Savol qaysi dars yoki testga tegishli: dars kodi yoki test nomi.',
      example: 'L-01-03',
    },
    {
      key: 'tur',
      width: 16,
      required: true,
      list: 'tur',
      description: 'Savol turi. Har bir tur qanday to\'ldirilishi "Turlar" varag\'ida.',
      example: 'bitta',
    },
    {
      key: 'savol_matni',
      width: 52,
      required: true,
      description: "Savol yoki topshiriq matni. Bo'sh joyni to'ldirish turida bo'sh joy ___ bilan belgilanadi.",
      example: "«Kitob» so'zida nechta bo'g'in bor?",
    },
    ...variantColumns,
    {
      key: 'togri_javob',
      width: 20,
      required: false,
      description: "To'g'ri javob. Formati savol turiga bog'liq (\"Turlar\" varag'iga qarang).",
      example: 'B',
    },
    {
      key: 'izoh',
      width: 40,
      required: false,
      description: "Javobdan keyin foydalanuvchiga ko'rsatiladigan tushuntirish.",
      example: "Ki-tob: ikki bo'g'in.",
    },
    {
      key: 'kompetensiya',
      width: 18,
      required: false,
      description: 'Kompetensiyalar faylidagi kod. Bir nechta bo\'lsa vergul bilan.',
      example: 'K2.1, K2.3',
    },
    {
      key: 'qiyinlik',
      width: 11,
      required: false,
      list: 'qiyinlik',
      description: "oson, o'rta yoki qiyin.",
      example: 'oson',
    },
    {
      key: 'ball',
      width: 8,
      required: false,
      description: "Savol uchun ball. Bo'sh qoldirilsa 1.",
      example: '1',
    },
    {
      key: 'rubrika',
      width: 12,
      required: false,
      description: "Qo'lda baholanadigan turlar (insho, audio_javob, fayl) uchun rubrika kodi.",
      example: 'R-001',
    },
    {
      key: 'media',
      width: 22,
      required: false,
      description: "Savolga biriktiriladigan rasm yoki audio faylining nomi. Faylning o'zi alohida yuboriladi.",
      example: 'L-01-03_a01.mp3',
    },
    {
      key: 'eslatma',
      width: 30,
      required: false,
      description: "O'zingiz uchun eslatma. Platformaga o'tkazilmaydi.",
      example: '',
    },
  ];

  addGuideSheet(wb, {
    title: 'PILLA — test savollari',
    purpose:
      "Bu faylga dars ichidagi mashqlar, dars testlari, diagnostik va yakuniy test savollari yoziladi. Bitta qator — bitta savol. Katta hajm uchun har bir bo'lim yoki test alohida faylda bo'lishi qulay.",
    steps: [
      '"Turlar" varag\'ida o\'n bir savol turining har biri uchun to\'ldirish qoidasi va namunasi bor. Avval shuni ko\'rib chiqing.',
      '"Savollar" varag\'ida har bir savol uchun bitta qator to\'ldiring: kod, modul, tegishli, tur va savol matni majburiy.',
      "Variantlar va to'g'ri javobni tanlangan turga mos to'ldiring.",
      "Rasm yoki audio kerak bo'lsa, media ustuniga fayl nomini yozing va faylni alohida yuboring.",
      "Tayyor faylni dars kodi yoki test nomi bilan nomlab yuboring, masalan: L-01-savollar.xlsx.",
    ],
    sheets: [{ name: 'Savollar', columns }],
    rules: [
      ...COMMON_RULES,
      "Diagnostik va yakuniy testlar tadqiqot vositasi: ularni tadqiqotchining o'zi tuzadi va asoslaydi.",
      "Bitta savolda bitta narsa so'ralsin. To'g'ri javob variantlar orasida aniq bitta (yoki tur shuni talab qilsa, aniq bir nechta) bo'lsin.",
      "Nashr qilingan testdagi savolni tuzatish yangi versiya yaratadi; eski natijalar eski matnga bog'liq qoladi.",
    ],
  });

  addDataSheet(
    wb,
    'Savollar',
    columns,
    [
      {
        kod: `${EXAMPLE_PREFIX}-L-01-03-Q01`,
        modul: 'L',
        tegishli: 'L-01-03',
        tur: 'bitta',
        savol_matni: "«Kitob» so'zida nechta bo'g'in bor?",
        variant_A: '1 ta',
        variant_B: '2 ta',
        variant_C: '3 ta',
        variant_D: '4 ta',
        togri_javob: 'B',
        izoh: "Ki-tob: ikki bo'g'in.",
        qiyinlik: 'oson',
        ball: 1,
      },
      {
        kod: `${EXAMPLE_PREFIX}-L-01-03-Q02`,
        modul: 'L',
        tegishli: 'L-01-03',
        tur: 'bosh_joy',
        savol_matni: 'Men maktab___ boraman.',
        togri_javob: 'ga',
        izoh: "Jo'nalish kelishigi qo'shimchasi: -ga.",
        qiyinlik: 'oson',
        ball: 1,
      },
      {
        kod: `${EXAMPLE_PREFIX}-L-01-03-Q03`,
        modul: 'L',
        tegishli: 'L-01-03',
        tur: 'moslashtirish',
        savol_matni: "So'zni turkumiga moslang.",
        variant_A: 'kitob = ot',
        variant_B: 'chiroyli = sifat',
        variant_C: "o'qimoq = fe'l",
        qiyinlik: "o'rta",
        ball: 3,
      },
    ],
    refs,
  );

  // "Turlar" varag'i: har bir tur uchun qoida va to'ldirilgan namuna.
  const typeColumns = [
    { key: 'tur', width: 16, required: false, description: 'Tur kodi: "Savollar" varag\'idagi tur ustuniga shu yoziladi.' },
    { key: 'nomi', width: 24, required: false, description: 'Turning nomi.' },
    { key: 'variantlar', width: 44, required: false, description: 'Variant ustunlari qanday to\'ldiriladi.' },
    { key: 'togri_javob', width: 44, required: false, description: "To'g'ri javob ustuni qanday to'ldiriladi." },
    { key: 'baholash', width: 24, required: false, description: 'Tizim qanday baholaydi.' },
    { key: 'namuna_savol', width: 44, required: false, description: 'Namuna savol matni.' },
    { key: 'namuna_variantlar', width: 40, required: false, description: 'Namuna variantlar.' },
    { key: 'namuna_javob', width: 18, required: false, description: "Namuna to'g'ri javob." },
  ];
  const samples = {
    bitta: ["«Kitob» so'zida nechta bo'g'in bor?", 'A: 1 ta · B: 2 ta · C: 3 ta · D: 4 ta', 'B'],
    bir_nechta: ['Quyidagilardan qaysilari unli harf?', 'A: a · B: b · C: o · D: d', 'A,C'],
    togri_notogri: ["«Olma» so'zi ot turkumiga kiradi.", '', "to'g'ri"],
    moslashtirish: ["So'zni turkumiga moslang.", "A: kitob = ot · B: chiroyli = sifat · C: o'qimoq = fe'l", ''],
    tartiblash: ["So'zlardan gap tuzing.", "A: Men · B: kitob · C: o'qiyman", ''],
    bosh_joy: ['Men maktab___ boraman.', '', 'ga'],
    qisqa_matn: ["«Kitoblar» so'zining o'zagini yozing.", '', 'kitob'],
    insho: ["«Mening birinchi o'qituvchim» mavzusida 150–200 so'zli insho yozing.", '', ''],
    audio_javob: ["Berilgan matnni ifodali o'qib, ovozingizni yozing.", '', ''],
    fayl: ['Shu mavzu bo\'yicha 1-sinf uchun bitta mashq tuzib, fayl sifatida yuklang.', '', ''],
    shkala: [
      'Men darsda interaktiv usullardan foydalanishga tayyorman.',
      "A: Mutlaqo qo'shilmayman · B: To'liq qo'shilaman",
      '5',
    ],
  };
  const typesSheet = addDataSheet(wb, 'Turlar', typeColumns, [], {});
  QUESTION_TYPES.forEach((t) => {
    const [question, variants, answer] = samples[t.code];
    typesSheet.addRow({
      tur: t.code,
      nomi: t.title,
      variantlar: t.variants,
      togri_javob: t.answer,
      baholash: t.grading,
      namuna_savol: question,
      namuna_variantlar: variants,
      namuna_javob: answer,
    });
  });
  typesSheet.getColumn(1).font = { name: 'Arial', size: 10, bold: true };

  addValuesSheet(wb, lists);
  await wb.xlsx.writeFile(path);
}

// ---------------------------------------------------------------------------
// 04 — Amaliy topshiriqlar va rubrikalar
// ---------------------------------------------------------------------------

export async function buildAssignments(path) {
  const wb = createWorkbook('PILLA — amaliy topshiriqlar va rubrikalar');
  const lists = {
    natija_turi: ['matn', 'fayl', 'dars_ishlanmasi', 'video', 'audio'],
    bosqich: [1, 2, 3, 4, 5],
  };
  const refs = planValueLists(lists);

  const assignmentColumns = [
    { key: 'kod', width: 14, required: true, description: 'Topshiriqning yagona kodi.', example: 'A-001' },
    { key: 'nomi', width: 36, required: true, description: 'Topshiriqning qisqa nomi.', example: 'Dars ishlanmasi tuzish' },
    {
      key: 'shart',
      width: 70,
      required: true,
      description: 'Talaba nima qilishi kerakligi: to\'liq va aniq. Hajm, format va topshirish shakli ham shu yerda.',
      example: "2-sinf ona tili darsi uchun 45 daqiqalik dars ishlanmasi tuzing.",
    },
    {
      key: 'natija_turi',
      width: 18,
      required: true,
      list: 'natija_turi',
      description: 'Talaba nimani topshiradi: matn, fayl, dars ishlanmasi (platformadagi tuzilgan shakl), video yoki audio.',
      example: 'dars_ishlanmasi',
    },
    {
      key: 'eng_past_bosqich',
      width: 12,
      required: true,
      list: 'bosqich',
      description: 'Topshiriq qaysi bosqichdan ochiladi. Amaliy topshiriqlar odatda 3-bosqichdan, video 4-bosqichdan.',
      example: '3',
    },
    {
      key: 'rubrika',
      width: 12,
      required: true,
      description: '"Rubrikalar" varag\'idagi rubrika kodi. Bitta rubrika bir nechta topshiriqda ishlatilishi mumkin.',
      example: 'R-001',
    },
    {
      key: 'kompetensiya',
      width: 18,
      required: false,
      description: 'Kompetensiya kodlari, vergul bilan. Rubrika mezonlarida ko\'rsatilgan bo\'lsa, bu yerda takrorlash shart emas.',
      example: 'K1.1, K1.2',
    },
    { key: 'eslatma', width: 30, required: false, description: "O'zingiz uchun eslatma. Platformaga o'tkazilmaydi.", example: '' },
  ];

  const rubricColumns = [
    { key: 'rubrika', width: 12, required: true, description: 'Rubrika kodi. Bitta rubrikaning barcha mezonlarida bir xil yoziladi.', example: 'R-001' },
    {
      key: 'rubrika_nomi',
      width: 30,
      required: false,
      description: 'Rubrika nomi. Faqat rubrikaning birinchi qatorida yoziladi.',
      example: 'Dars ishlanmasini baholash',
    },
    { key: 'mezon', width: 34, required: true, description: 'Baholanadigan bitta jihat.', example: 'Dars maqsadining aniqligi' },
    { key: 'vazn', width: 8, required: false, description: "Mezonning og'irligi. Bo'sh qoldirilsa 1.", example: '2' },
    { key: 'kompetensiya', width: 16, required: false, description: 'Shu mezon o\'lchaydigan kompetensiya kodi.', example: 'K1.1' },
    {
      key: 'daraja_1',
      width: 36,
      required: true,
      description: '"Yetarli emas" darajasining tavsifi: ish qanday bo\'lsa shu daraja qo\'yiladi.',
      example: "Maqsad yozilmagan yoki mavzuga mos emas",
    },
    { key: 'daraja_2', width: 36, required: true, description: '"Yetarli" darajasining tavsifi.', example: "Maqsad bor, lekin o'lchab bo'lmaydi" },
    { key: 'daraja_3', width: 36, required: true, description: '"Yaxshi" darajasining tavsifi.', example: "Maqsad aniq va o'lchanadi" },
    {
      key: 'daraja_4',
      width: 36,
      required: true,
      description: '"A\'lo" darajasining tavsifi.',
      example: "Maqsad aniq, o'lchanadi va o'quvchi yoshiga mos",
    },
  ];

  addGuideSheet(wb, {
    title: 'PILLA — amaliy topshiriqlar va rubrikalar',
    purpose:
      "Bu faylga Amaliyot modulidagi topshiriqlar va ularni baholash rubrikalari yoziladi. Rubrika — mezonlar va darajalar jadvali: mentor har bir mezon bo'yicha darajani tanlaydi, tizim bahoni tegishli kompetensiyaga yozadi.",
    steps: [
      'Avval "Rubrikalar" varag\'ini to\'ldiring: har bir mezon alohida qatorda, to\'rt daraja tavsifi bilan.',
      'Keyin "Topshiriqlar" varag\'ida har bir topshiriq uchun bitta qator yozing va rubrika kodini ko\'rsating.',
      "Insho, audio javob va fayl yuklash turidagi test savollari ham shu rubrikalardan foydalanishi mumkin.",
    ],
    sheets: [
      { name: 'Topshiriqlar', columns: assignmentColumns },
      { name: 'Rubrikalar', columns: rubricColumns },
    ],
    rules: [
      ...COMMON_RULES,
      "Darajalar to'rtta: 1 — yetarli emas, 2 — yetarli, 3 — yaxshi, 4 — a'lo. Yakuniy baholashda har bir kompetensiya kamida 2-darajada bo'lishi kerak.",
      "Daraja tavsifi kuzatsa bo'ladigan narsani aytsin (\"maqsad o'lchanadi\"), umumiy bahoni emas (\"yaxshi yozilgan\").",
      'Bitta rubrikada 3 tadan 7 tagacha mezon bo\'lishi qulay.',
    ],
  });

  addDataSheet(
    wb,
    'Topshiriqlar',
    assignmentColumns,
    [
      {
        kod: `${EXAMPLE_PREFIX}-A-001`,
        nomi: 'Dars ishlanmasi tuzish',
        shart: "2-sinf ona tili darsi uchun 45 daqiqalik dars ishlanmasi tuzing. Maqsad, dars bosqichlari, resurslar va baholash usulini ko'rsating.",
        natija_turi: 'dars_ishlanmasi',
        eng_past_bosqich: 3,
        rubrika: `${EXAMPLE_PREFIX}-R-001`,
      },
    ],
    refs,
  );

  addDataSheet(
    wb,
    'Rubrikalar',
    rubricColumns,
    [
      {
        rubrika: `${EXAMPLE_PREFIX}-R-001`,
        rubrika_nomi: 'Dars ishlanmasini baholash',
        mezon: 'Dars maqsadining aniqligi',
        vazn: 2,
        daraja_1: 'Maqsad yozilmagan yoki mavzuga mos emas',
        daraja_2: "Maqsad bor, lekin o'lchab bo'lmaydi",
        daraja_3: "Maqsad aniq va o'lchanadi",
        daraja_4: "Maqsad aniq, o'lchanadi va o'quvchi yoshiga mos",
      },
      {
        rubrika: `${EXAMPLE_PREFIX}-R-001`,
        mezon: 'Dars bosqichlarining izchilligi',
        vazn: 1,
        daraja_1: "Bosqichlar ko'rsatilmagan",
        daraja_2: "Bosqichlar bor, lekin o'zaro bog'lanmagan",
        daraja_3: 'Bosqichlar izchil va vaqt taqsimlangan',
        daraja_4: "Bosqichlar izchil, vaqt taqsimlangan va har biri maqsadga xizmat qiladi",
      },
    ],
    refs,
  );

  addValuesSheet(wb, lists);
  await wb.xlsx.writeFile(path);
}

// ---------------------------------------------------------------------------
// 05 — Audio ro'yxati
// ---------------------------------------------------------------------------

export async function buildAudioList(path) {
  const wb = createWorkbook("PILLA — audio yozuvlar ro'yxati");
  const lists = {
    tur: ['harf', 'tovush', "bo'g'in", "so'z", 'gap', 'matn', 'diktant'],
    surat: ['sekin', 'oddiy'],
    holat: ['yozilmagan', 'yozilgan', 'tekshirilgan'],
  };
  const refs = planValueLists(lists);

  const columns = [
    {
      key: 'fayl_nomi',
      width: 24,
      required: true,
      description: 'Audio faylning nomi: dars kodi, tagchiziq, "a" va tartib raqami.',
      example: 'L-01-03_a01.mp3',
    },
    { key: 'dars_kodi', width: 14, required: true, description: 'Audio qaysi darsda ishlatiladi.', example: 'L-01-03' },
    { key: 'tur', width: 12, required: true, list: 'tur', description: 'Nima yozilmoqda.', example: "so'z" },
    {
      key: 'matn',
      width: 60,
      required: true,
      description: "Aynan nima o'qilishi kerak. Diktor shu matnni o'qiydi; platformada audio ostida matn varianti sifatida ham ishlatiladi.",
      example: 'kitob',
    },
    {
      key: 'surat',
      width: 10,
      required: false,
      list: 'surat',
      description: "O'qish sur'ati. Alifbo va bo'g'in darslarida odatda sekin.",
      example: 'sekin',
    },
    { key: 'holat', width: 14, required: false, list: 'holat', description: "Ish holati: o'zingiz kuzatib borishingiz uchun.", example: 'yozilmagan' },
    { key: 'eslatma', width: 34, required: false, description: 'Diktor uchun izoh: urg\'u, ohang, pauza.', example: "Urg'u ikkinchi bo'g'inda" },
  ];

  addGuideSheet(wb, {
    title: "PILLA — audio yozuvlar ro'yxati",
    purpose:
      "Lingvistika modulidagi talaffuz namunalari, tinglab tushunish va diktant uchun kerak bo'ladigan barcha audio yozuvlar shu faylda rejalashtiriladi. Ro'yxat avval tuziladi, keyin yozuvlar bir o'tirishda yoziladi: shunda ovoz va sifat bir xil chiqadi.",
    steps: [
      '"Audio" varag\'ida har bir yozuv uchun bitta qator yozing: fayl nomi, dars kodi, tur va o\'qiladigan matn.',
      "Barcha yozuvlarni bir xil sharoitda, bitta diktor ovozida yozing.",
      "Har bir yozuvni ro'yxatdagi fayl nomi bilan saqlang va holat ustunini yangilang.",
      "Audio fayllarni shu ro'yxat bilan birga yuboring. Platforma tayyor bo'lgach, Admin panelida brauzerdan to'g'ridan-to'g'ri yozish ham mumkin bo'ladi.",
    ],
    sheets: [{ name: 'Audio', columns }],
    rules: [
      ...COMMON_RULES,
      "Format: MP3 yoki WAV. Bitta fayl — bitta birlik (bitta harf, bitta so'z yoki bitta matn).",
      "Sokin xonada, mikrofondan 15–20 sm masofada yozing. Yozuv boshida va oxirida yarim soniya sukut qoldiring.",
      'Talaffuz namunalari inson ovozida yoziladi: sun\'iy ovoz ishlatilmaydi.',
      "Fayl nomida bo'sh joy, apostrof va kirill harflari bo'lmasin.",
    ],
  });

  addDataSheet(
    wb,
    'Audio',
    columns,
    [
      {
        fayl_nomi: `${EXAMPLE_PREFIX}-L-01-01_a01.mp3`,
        dars_kodi: 'L-01-01',
        tur: 'harf',
        matn: 'A',
        surat: 'sekin',
        holat: 'yozilmagan',
        eslatma: 'Harf nomi aniq va alohida aytiladi',
      },
      {
        fayl_nomi: `${EXAMPLE_PREFIX}-L-04-02_a03.mp3`,
        dars_kodi: 'L-04-02',
        tur: "so'z",
        matn: 'kitob',
        surat: 'oddiy',
        holat: 'yozilmagan',
        eslatma: "Urg'u ikkinchi bo'g'inda",
      },
    ],
    refs,
  );

  addValuesSheet(wb, lists);
  await wb.xlsx.writeFile(path);
}
