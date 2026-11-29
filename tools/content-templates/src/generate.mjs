import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildLessonTemplate } from './lesson.mjs';
import { buildAssignments, buildAudioList, buildCompetencies, buildQuestions } from './workbooks.mjs';

// Shablonlar repozitoriy ildizidagi content-templates/ papkasiga yoziladi.
const outDir = fileURLToPath(new URL('../../../content-templates/', import.meta.url));

const templates = [
  ['01-kompetensiyalar.xlsx', buildCompetencies],
  ['02-test-savollari.xlsx', buildQuestions],
  ['03-dars-shabloni.docx', buildLessonTemplate],
  ['04-amaliy-topshiriq-va-rubrika.xlsx', buildAssignments],
  ['05-audio-royxati.xlsx', buildAudioList],
];

const run = promisify(execFile);

/**
 * Arxiv ichidagi papka yozuvlarini olib tashlaydi: ular bo'lsa, Word faylni
 * bulutli tahrirlash xizmati orqali ochishdan bosh tortishi mumkin.
 * `zip` olib tashlaydigan narsa topmasa xato kodi bilan chiqadi; bu holat xato emas.
 */
async function dropFolderEntries(path) {
  try {
    await run('zip', ['-d', path, '*/']);
  } catch (error) {
    if (error.code === 'ENOENT') console.warn("ogohlantirish: `zip` topilmadi, .docx tozalanmadi");
  }
}

await mkdir(outDir, { recursive: true });
for (const [name, build] of templates) {
  const path = `${outDir}${name}`;
  await build(path);
  if (name.endsWith('.docx')) await dropFolderEntries(path);
  console.log(`yaratildi: content-templates/${name}`);
}
