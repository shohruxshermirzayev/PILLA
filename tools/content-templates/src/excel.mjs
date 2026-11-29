import ExcelJS from 'exceljs';

/** Shablonlar uchun umumiy uslub. Ranglar docs/11-dizayn-tizimi.md dan. */
export const COLORS = {
  primary: 'FF1F6F54',
  white: 'FFFFFFFF',
  text: 'FF1C2421',
  muted: 'FF5B6661',
  border: 'FFE4DDD2',
  exampleFill: 'FFF3EEE6',
  noteFill: 'FFFFF6DD',
};

export const FONT = 'Arial';

/** Ro'yxatlar shu qatorgacha tekshiriladi; undan ko'p qator kerak bo'lsa yangi fayl ochiladi. */
export const MAX_ROW = 2000;

/** Birinchi ustuni shu so'z bilan boshlangan qatorlar namuna: import ularni o'tkazib yuboradi. */
export const EXAMPLE_PREFIX = 'NAMUNA';

export const GUIDE_SHEET = "Yo'riqnoma";
export const VALUES_SHEET = 'Qiymatlar';

export function createWorkbook(title) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PILLA';
  wb.title = title;
  wb.created = new Date();
  return wb;
}

function columnLetter(index) {
  let n = index;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

/**
 * "Qiymatlar" varag'idagi har bir ro'yxat uchun mutlaq manzilni hisoblaydi.
 * Varaq oxirida qo'shiladi, lekin manzillar oldindan kerak.
 */
export function planValueLists(lists) {
  const refs = {};
  Object.entries(lists).forEach(([name, values], i) => {
    const col = columnLetter(i + 1);
    refs[name] = `${VALUES_SHEET}!$${col}$2:$${col}$${values.length + 1}`;
  });
  return refs;
}

export function addValuesSheet(wb, lists) {
  const ws = wb.addWorksheet(VALUES_SHEET);
  Object.entries(lists).forEach(([name, values], i) => {
    const col = ws.getColumn(i + 1);
    col.width = 26;
    const head = ws.getCell(1, i + 1);
    head.value = name;
    styleHeaderCell(head);
    values.forEach((value, r) => {
      const cell = ws.getCell(r + 2, i + 1);
      cell.value = value;
      cell.font = { name: FONT, size: 10 };
    });
  });
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  const note = ws.getCell(1, Object.keys(lists).length + 2);
  note.value = "Bu varaqni o'zgartirmang: ro'yxatlar shu yerdan olinadi.";
  note.font = { name: FONT, size: 10, italic: true, color: { argb: COLORS.muted } };
  return ws;
}

function styleHeaderCell(cell) {
  cell.font = { name: FONT, size: 10, bold: true, color: { argb: COLORS.white } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.primary } };
  cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true };
  cell.border = { bottom: { style: 'thin', color: { argb: COLORS.border } } };
}

/**
 * Ma'lumot kiritiladigan varaq.
 * columns: [{ key, width, required, description, list?, listValues? }]
 * examples: namuna qatorlar (birinchi ustun qiymati EXAMPLE_PREFIX bilan boshlanadi).
 */
export function addDataSheet(wb, name, columns, examples, valueRefs) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1, xSplit: 1 }] });

  ws.columns = columns.map((c) => ({
    header: c.required ? `${c.key}*` : c.key,
    key: c.key,
    width: c.width,
    style: { font: { name: FONT, size: 10 }, alignment: { vertical: 'top', wrapText: true } },
  }));

  const header = ws.getRow(1);
  header.height = 30;
  columns.forEach((c, i) => {
    const cell = header.getCell(i + 1);
    styleHeaderCell(cell);
    cell.note = {
      texts: [{ font: { name: FONT, size: 9 }, text: `${c.required ? 'Majburiy. ' : 'Ixtiyoriy. '}${c.description}` }],
    };
  });

  examples.forEach((example) => {
    const row = ws.addRow(example);
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      if (colNumber > columns.length) return;
      cell.font = { name: FONT, size: 10, italic: true, color: { argb: COLORS.muted } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.exampleFill } };
      cell.alignment = { vertical: 'top', wrapText: true };
    });
  });

  columns.forEach((c, i) => {
    if (!c.list) return;
    const col = columnLetter(i + 1);
    ws.dataValidations.add(`${col}2:${col}${MAX_ROW}`, {
      type: 'list',
      allowBlank: true,
      formulae: [valueRefs[c.list]],
      showErrorMessage: true,
      errorStyle: 'error',
      errorTitle: "Noto'g'ri qiymat",
      error: "Ro'yxatdagi qiymatlardan birini tanlang.",
    });
  });

  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return ws;
}

/**
 * Birinchi varaq: fayl nima uchun, qanday to'ldiriladi, ustunlar tavsifi.
 * sheets: [{ name, columns }] — har bir ma'lumot varag'i uchun ustunlar jadvali chiqadi.
 */
export function addGuideSheet(wb, { title, purpose, steps, sheets, rules }) {
  const ws = wb.addWorksheet(GUIDE_SHEET);
  ws.columns = [{ width: 24 }, { width: 12 }, { width: 72 }, { width: 44 }];
  ws.properties.defaultRowHeight = 16;

  const paragraph = (text, { bold = false, size = 10, fill, height } = {}) => {
    const row = ws.addRow([text]);
    ws.mergeCells(row.number, 1, row.number, 4);
    const cell = row.getCell(1);
    cell.font = { name: FONT, size, bold, color: { argb: COLORS.text } };
    cell.alignment = { vertical: 'top', wrapText: true };
    if (fill) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    // Birlashtirilgan katak balandligi o'zi moslashmaydi: matn uzunligidan taxmin qilinadi.
    row.height = height ?? Math.max(18, Math.ceil(text.length / 125) * (size + 5));
    return row;
  };
  const gap = () => ws.addRow([]);

  paragraph(title, { bold: true, size: 14, height: 26 });
  paragraph(purpose);
  gap();

  paragraph('Qanday to\'ldiriladi', { bold: true, size: 11 });
  steps.forEach((step, i) => paragraph(`${i + 1}. ${step}`));
  gap();

  sheets.forEach((sheet) => {
    paragraph(`"${sheet.name}" varag'i ustunlari`, { bold: true, size: 11 });
    const head = ws.addRow(['Ustun', 'Majburiy', 'Tavsif', 'Misol']);
    head.height = 20;
    head.eachCell((cell) => styleHeaderCell(cell));
    sheet.columns.forEach((c) => {
      const row = ws.addRow([c.key, c.required ? 'ha' : "yo'q", c.description, c.example ?? '']);
      row.eachCell((cell) => {
        cell.font = { name: FONT, size: 10 };
        cell.alignment = { vertical: 'top', wrapText: true };
        cell.border = { bottom: { style: 'hair', color: { argb: COLORS.border } } };
      });
      row.getCell(1).font = { name: FONT, size: 10, bold: true };
      const longest = Math.max(c.description.length / 72, String(c.example ?? '').length / 44);
      row.height = Math.max(16, Math.ceil(longest) * 14);
    });
    gap();
  });

  paragraph('Qoidalar', { bold: true, size: 11 });
  rules.forEach((rule) => paragraph(`•  ${rule}`, { fill: COLORS.noteFill }));

  ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 };
  return ws;
}

/** Barcha shablonlarda takrorlanadigan qoidalar. */
export const COMMON_RULES = [
  `Kulrang qatorlar namuna. Ularni o'chirib tashlashingiz mumkin; qoldirsangiz ham tizim "${EXAMPLE_PREFIX}" bilan boshlangan qatorlarni o'tkazib yuboradi.`,
  'Ustun sarlavhalarini, ustunlar tartibini va varaq nomlarini o\'zgartirmang. Yulduzcha (*) qo\'yilgan ustunlar majburiy.',
  "Kodlarda faqat lotin harflari, raqamlar va chiziqcha ishlating; bo'sh joy va apostrof qo'ymang. Har bir kod fayl ichida yagona bo'lsin.",
  "o' va g' harflarini oddiy apostrof bilan yozavering: tizim barcha yozilish variantlarini bir xil qabul qiladi.",
  "Sarlavha ustiga sichqonchani olib borsangiz, ustun tavsifi chiqadi.",
];
