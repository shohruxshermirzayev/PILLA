// Ishchi yoki sinov serveri sozlamasini joylashdan oldin tekshiradi (src/lib/deploy-check.ts qoidalari).
//
//   set -a; . /opt/pilla/.env.production; set +a; pnpm --filter @pilla/web check:deploy-env   (repo nusxasidan)
// Konteynerda xuddi shu qoidalar ishga tushishda avtomatik tekshiriladi: `docker compose logs web | grep deploy_check`.
//
// Natijada faqat qoida kodi va o'zgaruvchi nomi chiqadi — qiymatlar (parol, kalit) hech qachon. Xato bo'lsa chiqish kodi 1.
// `SUPABASE_SECRET_KEY` va baza ishlab turgan bo'lsa, qo'shimcha: xodimlar uchun majburiy TOTP yoqilganmi
// (`staff_mfa_required`, docs/deploy/ADMIN-MFA.md) — o'chiq bo'lsa ogohlantirish (birinchi Admin hali TOTP yoqmagan bo'lishi mumkin).

import { createClient } from "@supabase/supabase-js";
import { deployEnvironment, deploymentFindings, formatFinding } from "../src/lib/deploy-check.ts";

const env = process.env;
const target = deployEnvironment(env);
if (target === null) {
  console.error("DEPLOY_ENV berilmagan: production yoki staging deb bering.");
  process.exit(2);
}

const findings = deploymentFindings(env);

if (target !== "invalid" && !findings.some((finding) => finding.level === "error") && env.SUPABASE_URL && env.SUPABASE_SECRET_KEY) {
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { data, error } = await admin.rpc("staff_mfa_required");
  if (error) findings.push({ level: "warning", code: "DB_UNREACHABLE_OR_NOT_MIGRATED", variables: ["SUPABASE_URL"] });
  else if (data !== true) findings.push({ level: "warning", code: "STAFF_MFA_NOT_REQUIRED", variables: [] });
}

for (const finding of findings) console.log(formatFinding(finding));
const errors = findings.filter((finding) => finding.level === "error").length;
console.log(errors === 0 ? `OK (${target}): xato yo'q, ogohlantirish ${findings.length}.` : `XATO (${target}): ${errors} ta.`);
process.exit(errors === 0 ? 0 : 1);
