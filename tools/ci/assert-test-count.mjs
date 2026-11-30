// Test sonidan himoya (docs/ARCHITECTURE_MIGRATION_PLAN.md §2, 4-qoida).
// Vitest JSON hisobotini o'qiydi: o'tgan testlar soni berilgan chegaradan kam bo'lsa yoki
// birorta test yiqilgan bo'lsa, xato bilan chiqadi. O'tkazib yuborilgan (skip, todo) testlar
// "o'tgan" hisoblanmaydi, shuning uchun testni o'chirib qo'yish ham chegarani buzadi.
//
// Ishlatish: node tools/ci/assert-test-count.mjs <hisobot.json> <eng kam son> [nom]
import { readFileSync } from 'node:fs';

const [reportPath, minimumText, label = 'testlar'] = process.argv.slice(2);
const minimum = Number(minimumText);

if (!reportPath || !Number.isInteger(minimum) || minimum < 1) {
  console.error('Ishlatish: node tools/ci/assert-test-count.mjs <hisobot.json> <eng kam son> [nom]');
  process.exit(2);
}

let report;
try {
  report = JSON.parse(readFileSync(reportPath, 'utf8'));
} catch (error) {
  console.log(`::error title=Test sonidan himoya::${label}: hisobot o'qilmadi (${reportPath}): ${error.message}`);
  process.exit(1);
}

const passed = report.numPassedTests ?? 0;
const failed = report.numFailedTests ?? 0;
const skipped = (report.numPendingTests ?? 0) + (report.numTodoTests ?? 0);
const summary = `${label}: o'tdi ${passed}, yiqildi ${failed}, o'tkazib yuborildi ${skipped}, chegara ${minimum}`;

if (failed > 0 || passed < minimum) {
  console.log(`::error title=Test sonidan himoya::${summary}`);
  process.exit(1);
}

console.log(`::notice title=Test soni::${summary}`);
