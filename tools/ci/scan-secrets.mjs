// Maxfiy kalitlar skaneri (docs/SECURITY_AND_PRIVACY.md §6, §8).
//
// Repozitoriy ochiq: unga tushgan kalit oshkor bo'lgan hisoblanadi. Bu skript git kuzatayotgan barcha
// fayllarni taniqli kalit ko'rinishlari bo'yicha tekshiradi va topilsa CI'ni to'xtatadi.
// Topilgan qiymat chop etilmaydi: faqat fayl, qator va kalit turi.
//
// Cheklovlar: faqat hozirgi fayllar tekshiriladi (tarix emas) va faqat quyidagi ko'rinishlar.
// Kalit baribir tushib qolsa: uni darhol bekor qiling va yangisini yarating — faylni o'chirish yetarli emas.
//
// Ishlatish: node tools/ci/scan-secrets.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const PATTERNS = [
  ['Anthropic API kaliti', /sk-ant-[A-Za-z0-9_-]{20,}/g],
  ['OpenAI API kaliti', /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{32,}/g],
  ['Google API kaliti', /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ['Supabase maxfiy kaliti', /\bsb_secret_[A-Za-z0-9_-]{20,}/g],
  ['JWT (masalan, service_role kaliti)', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g],
  ['Maxfiy kalit bloki', /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/g],
  ['Telegram bot tokeni', /\b\d{8,10}:[A-Za-z0-9_-]{35}\b/g],
  ['GitHub tokeni', /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g],
  ['AWS kalit identifikatori', /\bAKIA[0-9A-Z]{16}\b/g],
  ["Parolli ulanish manzili (lokal bo'lmagan)", /\b(?:postgres(?:ql)?|redis|mongodb(?:\+srv)?|amqp):\/\/[^\s:@/'"`]+:[^\s@/'"`]{8,}@(?!127\.0\.0\.1|localhost|postgres\b|db\b)[^\s'"`]+/g],
];

// Testlardagi namuna qiymatlar: ular ataylab shunday nomlangan va hech qayerda ishlamaydi.
const ALLOWED = [/FAQAT-SINOV/, /namuna_kalit/, /change-me-local-only/];

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
const findings = [];
let scanned = 0;

for (const file of files) {
  let size;
  try {
    size = statSync(file).size;
  } catch {
    continue; // o'chirilgan, lekin hali indeksda
  }
  if (size > 2_000_000) continue;
  const content = readFileSync(file);
  if (content.includes(0)) continue; // ikkilik fayl
  scanned += 1;
  const lines = content.toString('utf8').split('\n');
  lines.forEach((line, index) => {
    for (const [name, pattern] of PATTERNS) {
      for (const match of line.matchAll(pattern)) {
        if (ALLOWED.some((allowed) => allowed.test(match[0]) || allowed.test(line))) continue;
        findings.push({ file, line: index + 1, name });
      }
    }
  });
}

if (findings.length > 0) {
  for (const finding of findings) {
    console.log(`::error file=${finding.file},line=${finding.line},title=Maxfiy kalit::${finding.name}: ${finding.file}:${finding.line}`);
  }
  console.log(`::error title=Maxfiy kalitlar skaneri::${findings.length} ta shubhali qiymat topildi. Kalitni darhol bekor qiling va yangisini yarating.`);
  process.exit(1);
}
console.log(`::notice title=Maxfiy kalitlar skaneri::${scanned} ta fayl tekshirildi, kalit topilmadi`);
