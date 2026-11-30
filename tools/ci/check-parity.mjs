// Paritet tekshiruvi (docs/ARCHITECTURE_MIGRATION_PLAN.md §2, 4-qoida; docs/M3_REPORT.md).
//
// Eski tizimning har bir testi yangi tizimda o'z o'rniga ega ekanini tekshiradi:
//   mapped  — yangi testlarga bog'langan; ular mavjud va o'tgan bo'lishi shart;
//   retired — bekor qilingan; sababi yozilgan bo'lishi shart;
//   pending — ko'rsatilgan bosqichni kutmoqda; faqat --allow-pending bilan ruxsat etiladi.
//
// Ro'yxat (tools/ci/parity-manifest.json) eski testlar hisobotiga aynan mos bo'lishi shart:
// eski test qo'shilsa, o'chirilsa yoki nomi o'zgarsa, ro'yxat ham yangilanmaguncha tekshiruv yiqiladi.
//
// Ishlatish:
//   node tools/ci/check-parity.mjs --manifest <ro'yxat.json> --legacy <eski hisobot.json>
//        --new <yangi hisobot.json> [--new <yana biri.json>] [--allow-pending]
//
// Hisobotlar Vitest'ning JSON formatida (--reporter=json).
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const options = { manifest: null, legacy: null, new: [], allowPending: false };
for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg === '--allow-pending') options.allowPending = true;
  else if (arg === '--manifest') options.manifest = args[(index += 1)];
  else if (arg === '--legacy') options.legacy = args[(index += 1)];
  else if (arg === '--new') options.new.push(args[(index += 1)]);
  else {
    console.error(`Noma'lum argument: ${arg}`);
    process.exit(2);
  }
}
if (!options.manifest || !options.legacy || options.new.length === 0) {
  console.error("Ishlatish: node tools/ci/check-parity.mjs --manifest <fayl> --legacy <hisobot> --new <hisobot> [--new ...] [--allow-pending]");
  process.exit(2);
}

/** Hisobotdagi testlar: to'liq nom → holat (`passed`, `failed`, ...). */
function readReport(path) {
  const report = JSON.parse(readFileSync(path, 'utf8'));
  const tests = new Map();
  for (const file of report.testResults ?? []) {
    for (const assertion of file.assertionResults ?? []) tests.set(assertion.fullName, assertion.status);
  }
  return tests;
}

const manifest = JSON.parse(readFileSync(options.manifest, 'utf8'));
const legacyTests = readReport(options.legacy);
const newTests = new Map();
for (const path of options.new) {
  for (const [name, status] of readReport(path)) newTests.set(name, status);
}

const problems = [];
const counts = { mapped: 0, retired: 0, pending: 0 };
const listed = new Set();

for (const entry of manifest.tests) {
  if (listed.has(entry.legacy)) problems.push(`ro'yxatda ikki marta: "${entry.legacy}"`);
  listed.add(entry.legacy);

  if (!legacyTests.has(entry.legacy)) {
    problems.push(`ro'yxatda bor, eski testlarda yo'q: "${entry.legacy}"`);
    continue;
  }
  if (legacyTests.get(entry.legacy) !== 'passed') {
    problems.push(`eski test o'tmagan (${legacyTests.get(entry.legacy)}): "${entry.legacy}"`);
  }

  if (entry.status === 'mapped') {
    counts.mapped += 1;
    if (!Array.isArray(entry.new) || entry.new.length === 0) {
      problems.push(`yangi test ko'rsatilmagan: "${entry.legacy}"`);
      continue;
    }
    for (const name of entry.new) {
      if (!newTests.has(name)) problems.push(`yangi test topilmadi: "${name}" (eski: "${entry.legacy}")`);
      else if (newTests.get(name) !== 'passed') problems.push(`yangi test o'tmagan (${newTests.get(name)}): "${name}"`);
    }
  } else if (entry.status === 'retired') {
    counts.retired += 1;
    if (!entry.reason?.trim()) problems.push(`bekor qilish sababi yozilmagan: "${entry.legacy}"`);
    for (const name of entry.replacedBy ?? []) {
      if (!newTests.has(name)) problems.push(`o'rniga ko'rsatilgan test topilmadi: "${name}" (eski: "${entry.legacy}")`);
    }
  } else if (entry.status === 'pending') {
    counts.pending += 1;
    if (!entry.until?.trim()) problems.push(`qaysi bosqichni kutayotgani yozilmagan: "${entry.legacy}"`);
    if (!options.allowPending) problems.push(`hali ko'chirilmagan (${entry.until}): "${entry.legacy}"`);
  } else {
    problems.push(`noma'lum holat "${entry.status}": "${entry.legacy}"`);
  }
}

for (const name of legacyTests.keys()) {
  if (!listed.has(name)) problems.push(`eski test ro'yxatga kiritilmagan: "${name}"`);
}

const summary = `eski testlar ${legacyTests.size}: bog'langan ${counts.mapped}, bekor qilingan ${counts.retired}, kutmoqda ${counts.pending}; yangi testlar ${newTests.size}`;

if (problems.length > 0) {
  for (const problem of problems) console.log(`XATO  ${problem}`);
  console.log(`::error title=Paritet::${problems.length} ta muammo. ${summary}. Birinchisi: ${problems[0].replaceAll('%', '')}`);
  process.exit(1);
}
console.log(`::notice title=Paritet::${summary}`);
