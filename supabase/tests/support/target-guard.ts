import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Testlar qaysi bazaga ulanishini tekshiradi — **fail-closed**: shubhali manzilda testlar boshlanmaydi.
 *
 * To'liq yo'l testlari (haqiqiy Supabase) bazaga yozadi: test hisoblari, ariza, urinishlar hisoblagichi. Asosiy
 * lokal bazada (haqiqiy hisoblar) bunday testlar iz qoldiradi — 2026-11-30 da shunday 26 ta test hisobi qolgan.
 * Shuning uchun:
 *
 * - manzil faqat shu kompyuterdagi (loopback) server bo'lishi mumkin — tashqi yoki ishchi baza hech qachon;
 * - asosiy lokal stekning portlari (`supabase/config.jsonc`: API, baza, shadow) lokalda taqiqlangan — testlar
 *   alohida sinov stekida yuradi (boshqa `project_id` va portlar, supabase/README.md);
 * - istisno faqat GitHub Actions: u yerda stek har safar toza yaratiladi va boshqa ma'lumot yo'q.
 *
 * O'chirib qo'yadigan o'zgaruvchi ataylab yo'q. Xato xabarida faqat o'zgaruvchi nomi va port bo'ladi (manzildagi
 * parol emas).
 */
export class UnsafeTestTargetError extends Error {
  constructor(variable: string, reason: string) {
    super(
      `Test bazasi xavfli: ${variable} — ${reason}. Testlar asosiy yoki tashqi bazada yurmaydi; alohida lokal sinov ` +
        'stekidan foydalaning (supabase/README.md, «Bir nechta lokal stek»).',
    );
    this.name = 'UnsafeTestTargetError';
  }
}

const LOOPBACK = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);
const TARGET_VARIABLES = ['SUPABASE_DB_URL', 'SUPABASE_API_URL'] as const;

/**
 * Repozitoriydagi asosiy stek konfiguratsiyasi: joriy papkadan yuqoriga qarab `supabase/config.jsonc` qidiriladi
 * (`import.meta` ishlatilmaydi: Playwright konfiguratsiyasi bu faylni CommonJS sifatida yuklaydi). Topilmasa —
 * xato: portlar noma'lum bo'lsa himoya testlarni o'tkazib yubormaydi.
 */
export function mainStackConfigPath(start: string = process.cwd()): string {
  for (let dir = start; ; dir = dirname(dir)) {
    const candidate = join(dir, 'supabase', 'config.jsonc');
    if (existsSync(candidate)) return candidate;
    if (dirname(dir) === dir) break;
  }
  throw new UnsafeTestTargetError('supabase/config.jsonc', 'asosiy stek konfiguratsiyasi topilmadi (portlar noma’lum)');
}

/** Asosiy lokal stekning portlari — repozitoriydagi `supabase/config.jsonc` dan (portlar o'zgarsa, himoya ham). */
export function mainStackPorts(configText: string = readFileSync(mainStackConfigPath(), 'utf8')): Set<number> {
  // JSONC: izohlar olib tashlanadi (qator izohi faqat qator boshida yoki bo'sh joydan keyin — manzildagi `//` emas).
  const json = configText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  const config = JSON.parse(json) as { api?: { port?: number }; db?: { port?: number; shadow_port?: number } };
  const ports = [config.api?.port, config.db?.port, config.db?.shadow_port].filter((port): port is number => Number.isInteger(port));
  if (ports.length < 2) throw new Error('supabase/config.jsonc dan asosiy stek portlari o‘qilmadi');
  return new Set(ports);
}

function defaultPort(protocol: string): number {
  if (protocol === 'postgresql:' || protocol === 'postgres:') return 5432;
  return protocol === 'https:' ? 443 : 80;
}

/** Muhitdagi test manzillarini tekshiradi; xavfli bo'lsa `UnsafeTestTargetError`. Manzil berilmagan bo'lsa — hech narsa. */
export function assertSafeTestTarget(env: Record<string, string | undefined> = process.env, mainPorts: Set<number> = mainStackPorts()): void {
  const ci = env.GITHUB_ACTIONS === 'true';
  for (const variable of TARGET_VARIABLES) {
    const value = env[variable];
    if (!value) continue;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new UnsafeTestTargetError(variable, "manzilni o'qib bo'lmadi");
    }
    if (!LOOPBACK.has(url.hostname)) throw new UnsafeTestTargetError(variable, 'lokal bo‘lmagan server');
    const port = url.port ? Number(url.port) : defaultPort(url.protocol);
    if (!ci && mainPorts.has(port)) throw new UnsafeTestTargetError(variable, `asosiy lokal stekning porti (${port})`);
  }
}
