/**
 * Brauzer testlari uchun sun'iy PDF: haqiqiy hujjat yoki shaxsiy ma'lumot ishlatilmaydi. Har bir sahifada katta
 * matn (sahifa raqami bilan) — rasm chizilganini va burilganini ko'rish uchun. `marker` har bir faylni noyob qiladi
 * (xesh bo'yicha takrorni tekshirishda kerak).
 */
export function syntheticPdf(options: { pages: number; width: number; height: number; marker: string }): Buffer {
  const { pages, width, height, marker } = options;
  const objects: string[] = [];
  const add = (body: string) => {
    objects.push(body);
    return objects.length;
  };

  const catalog = add(""); // 1 — keyin to'ldiriladi
  const pagesId = add(""); // 2 — keyin to'ldiriladi
  const font = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  const kids: number[] = [];
  for (let page = 1; page <= pages; page += 1) {
    const text = `PILLA test ${marker} - ${page}/${pages}`.replace(/[()\\]/g, "");
    const stream = `BT /F1 ${Math.round(width / 18)} Tf 40 ${Math.round(height / 2)} Td (${text}) Tj ET\n0 0 1 RG 8 w 20 20 ${width - 40} ${height - 40} re S`;
    const content = add(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /Font << /F1 ${font} 0 R >> >> /Contents ${content} 0 R >>`));
  }
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages} >>`;

  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) out += `${String(offset).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
