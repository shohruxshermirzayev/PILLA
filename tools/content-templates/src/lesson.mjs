import { writeFile } from 'node:fs/promises';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

const FONT = 'Arial';
const PRIMARY = '1F6F54';
const MUTED = '5B6661';
const BORDER = 'E4DDD2';
const HEADER_FILL = 'F3EEE6';

// A4, 2,54 sm hoshiya: matn kengligi 9026 DXA.
const CONTENT_WIDTH = 9026;

/** Tizim darsni shu sarlavhalar bo'yicha o'qiydi: importda aynan shu matnlar qidiriladi. */
export const LESSON_SECTIONS = {
  meta: "Dars ma'lumotlari",
  content: 'Mazmun',
  methodology: 'Metodika',
  test: 'Dars testi',
  media: "Media ro'yxati",
};

const text = (value, opts = {}) => new TextRun({ text: value, font: FONT, size: 22, ...opts });
const placeholder = (value) => text(value, { italics: true, color: MUTED });

const para = (children, opts = {}) =>
  new Paragraph({ children: Array.isArray(children) ? children : [children], spacing: { after: 120 }, ...opts });

const h1 = (value) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: value, font: FONT })] });
const h2 = (value) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: value, font: FONT })] });

const bullet = (value) =>
  new Paragraph({ numbering: { reference: 'bullets', level: 0 }, spacing: { after: 60 }, children: [text(value)] });

const cellBorder = { style: BorderStyle.SINGLE, size: 4, color: BORDER };
const borders = { top: cellBorder, bottom: cellBorder, left: cellBorder, right: cellBorder };

function cell(children, width, { header = false } = {}) {
  return new TableCell({
    width: { size: width, type: WidthType.DXA },
    borders,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    shading: header ? { type: ShadingType.CLEAR, fill: HEADER_FILL, color: 'auto' } : undefined,
    children: [new Paragraph({ children: Array.isArray(children) ? children : [children] })],
  });
}

function table(widths, rows, { headerRow = false } = {}) {
  return new Table({
    width: { size: CONTENT_WIDTH, type: WidthType.DXA },
    columnWidths: widths,
    rows: rows.map(
      (row, r) =>
        new TableRow({
          tableHeader: headerRow && r === 0,
          children: row.map((value, c) => {
            const isHeader = (headerRow && r === 0) || (!headerRow && c === 0);
            const run =
              typeof value === 'string'
                ? isHeader
                  ? text(value, { bold: true })
                  : value.startsWith('[')
                    ? placeholder(value)
                    : text(value)
                : value;
            return cell(run, widths[c], { header: isHeader });
          }),
        }),
    ),
  });
}

const spacer = () => new Paragraph({ children: [], spacing: { after: 120 } });

export async function buildLessonTemplate(path) {
  const doc = new Document({
    creator: 'PILLA',
    title: 'PILLA — dars shabloni',
    styles: {
      default: {
        document: { run: { font: FONT, size: 22 } },
        title: {
          run: { font: FONT, size: 44, bold: true, color: PRIMARY },
          paragraph: { spacing: { before: 0, after: 120 }, keepNext: true },
        },
        heading1: {
          run: { font: FONT, size: 32, bold: true, color: PRIMARY },
          paragraph: { spacing: { before: 360, after: 120 }, keepNext: true },
        },
        heading2: {
          run: { font: FONT, size: 26, bold: true },
          paragraph: { spacing: { before: 240, after: 100 }, keepNext: true },
        },
      },
    },
    numbering: {
      config: [
        {
          reference: 'bullets',
          levels: [
            {
              level: 0,
              format: LevelFormat.BULLET,
              text: '•',
              alignment: AlignmentType.LEFT,
              style: { paragraph: { indent: { left: 540, hanging: 270 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: { page: { margin: { top: 1440, bottom: 1440, left: 1440, right: 1440 } } },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({ text: 'PILLA · dars shabloni · v1 · ', font: FONT, size: 16, color: MUTED }),
                  new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: MUTED }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: 'PILLA — dars shabloni', font: FONT })] }),
          para(
            text(
              "Bitta fayl — bitta dars. Kulrang, kvadrat qavs ichidagi matnni o'z matningiz bilan almashtiring. Yashil sarlavhalarni o'zgartirmang.",
            ),
          ),

          h1("Qanday to'ldiriladi"),
          bullet('Bu faylning nusxasini oling va dars kodi bilan nomlang, masalan: L-01-03-dars.docx.'),
          bullet(
            `"${LESSON_SECTIONS.meta}", "${LESSON_SECTIONS.content}", "${LESSON_SECTIONS.methodology}", "${LESSON_SECTIONS.test}" va "${LESSON_SECTIONS.media}" sarlavhalarini o'zgartirmang: tizim darsni shu sarlavhalar bo'yicha o'qiydi.`,
          ),
          bullet('Dars ichidagi o\'z sarlavhalaringiz uchun Word dagi "Sarlavha 2" (Heading 2) uslubidan foydalaning.'),
          bullet("Rasm, audio, video va mashqlar matn ichiga maxsus belgi bilan qo'yiladi. Belgilar ro'yxati hujjat oxirida."),
          bullet("Rasm va audio fayllarni hujjat ichiga joylamang: ularni alohida fayl sifatida yuboring, bu yerda faqat nomini yozing."),
          bullet("Mashq savollari alohida, 02-test-savollari.xlsx faylida yoziladi; bu yerda faqat savol kodi ko'rsatiladi."),
          bullet(`Tayyor darsdan "Qanday to'ldiriladi" va "Belgilar ma'lumotnomasi" bo'limlarini o'chirib tashlasangiz bo'ladi.`),

          h1(LESSON_SECTIONS.meta),
          table(
            [2800, 6226],
            [
              ['Dars kodi', '[L-01-03 — modul harfi, bo\'lim raqami, dars raqami]'],
              ['Modul', '[P, I, L yoki A]'],
              ['Kurs', '[kurs nomi]'],
              ["Bo'lim", "[bo'lim raqami va nomi]"],
              ['Dars nomi', '[dars nomi]'],
              ['Asosiy dars', "[ha yoki yo'q — bosqich mezonlarida faqat asosiy darslar hisoblanadi]"],
              ['Fanlar', '[faqat Integratsiya moduli uchun: kamida ikkita fan]'],
              ['Oldingi shart', "[oldin tugatilishi kerak bo'lgan dars kodi yoki bo'sh]"],
              ['Taxminiy vaqt', '[daqiqada]'],
              ['Muallif', '[F.I.Sh.]'],
            ],
          ),

          h1(LESSON_SECTIONS.content),
          para(placeholder('[Dars matnini shu yerdan boshlang: mavzuga qisqa kirish.]')),
          h2("[Dars ichidagi bo'lim sarlavhasi]"),
          para(placeholder("[Asosiy matn. Qisqa xatboshilar bilan yozing: o'quvchi telefonda o'qiydi.]")),
          para(placeholder('[RASM: L-01-03_r01.jpg | Rasm ostidagi izoh]')),
          para(placeholder('[AUDIO: L-01-03_a01.mp3 | Tinglang va takrorlang]')),
          para(placeholder("[ESLATMA: Esda tuting — ajratib ko'rsatiladigan muhim fikr.]")),
          para(placeholder('[MASHQ: L-01-03-Q01]')),
          para(placeholder('[MASHQ: L-01-03-Q02]')),

          h1(LESSON_SECTIONS.methodology),
          para(
            text(
              "Lingvistika modulida bu bo'lim majburiy. Boshqa modullarda kerak bo'lmasa, sarlavhani qoldirib, ostini bo'sh qoldiring.",
              { size: 20, color: MUTED },
            ),
          ),
          para(placeholder("[Shu mavzuni boshlang'ich sinf o'quvchilariga qanday o'rgatish: usullar, ketma-ketlik.]")),
          h2("[Masalan: O'quvchilarning tipik xatolari]"),
          para(placeholder('[Matn.]')),
          para(placeholder('[VIDEO: L-01-03_v01.mp4 | Namuna dars lavhasi]')),
          para(placeholder('[TOPSHIRIQ: Shu mavzu bo\'yicha 1-sinf uchun bitta mashq tuzing va tavsiflang. | R-001]')),

          h1(LESSON_SECTIONS.test),
          para(text('Dars oxiridagi test. Savollarning o\'zi 02-test-savollari.xlsx faylida.', { size: 20, color: MUTED })),
          table(
            [2800, 6226],
            [
              ["O'tish bali (foiz)", '[60]'],
              ['Savol kodlari', '[L-01-03-Q05, L-01-03-Q06, L-01-03-Q07]'],
            ],
          ),

          h1(LESSON_SECTIONS.media),
          para(text("Shu darsda ishlatilgan barcha rasm, audio va video fayllar.", { size: 20, color: MUTED })),
          table(
            [2700, 1300, 3626, 1400],
            [
              ['Fayl nomi', 'Turi', 'Tavsif', 'Tayyor'],
              ['[L-01-03_r01.jpg]', '[rasm]', '[nima tasvirlangan]', "[ha / yo'q]"],
              ['[L-01-03_a01.mp3]', '[audio]', "[nima o'qilgan]", "[ha / yo'q]"],
              ['[L-01-03_v01.mp4]', '[video]', "[nima ko'rsatilgan]", "[ha / yo'q]"],
            ],
            { headerRow: true },
          ),

          h1("Belgilar ma'lumotnomasi"),
          para(text("Belgi alohida xatboshida yoziladi. Tik chiziqdan (|) keyingi qism — izoh.", { size: 20, color: MUTED })),
          table(
            [3300, 2700, 3026],
            [
              ['Belgi', "Ma'nosi", 'Misol'],
              [text('[RASM: fayl | izoh]'), text('Rasm, ostida izoh bilan'), text('[RASM: L-01-03_r01.jpg | A harfi]')],
              [text('[AUDIO: fayl | izoh]'), text('Audio pleyer'), text('[AUDIO: L-01-03_a01.mp3 | Tinglang]')],
              [
                text('[VIDEO: fayl yoki havola | izoh]'),
                text('Video: yuklangan fayl yoki tashqi havola'),
                text('[VIDEO: L-01-03_v01.mp4 | Namuna dars]'),
              ],
              [text('[FAYL: fayl | nom]'), text('Yuklab olinadigan hujjat'), text('[FAYL: L-01-03_f01.pdf | Tarqatma material]')],
              [text('[ESLATMA: matn]'), text("Ajratib ko'rsatilgan maslahat yoki ogohlantirish"), text('[ESLATMA: Esda tuting — ...]')],
              [
                text('[MASHQ: savol kodi]'),
                text('Savollar faylidagi interaktiv savol; javob darhol tekshiriladi'),
                text('[MASHQ: L-01-03-Q01]'),
              ],
              [
                text('[TOPSHIRIQ: matn | rubrika kodi]'),
                text("Qo'lda, rubrika bo'yicha baholanadigan ish"),
                text('[TOPSHIRIQ: Mashq tuzing. | R-001]'),
              ],
            ],
            { headerRow: true },
          ),
          spacer(),
        ],
      },
    ],
  });

  await writeFile(path, await Packer.toBuffer(doc));
}
