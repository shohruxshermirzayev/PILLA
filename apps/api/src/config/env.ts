import { z } from 'zod';

/**
 * Muhit o'zgaruvchilari. Ilova ishga tushganda tekshiriladi: majburiy qiymat
 * yo'q yoki noto'g'ri bo'lsa, ilova tushunarli xato bilan to'xtaydi va
 * yarim sozlangan holda ishlamaydi.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
});

export type Env = z.infer<typeof envSchema>;
