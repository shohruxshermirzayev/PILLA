import { expect, type Page } from "@playwright/test";
import uz from "../../../messages/uz.json";

/**
 * Ro'yxatdan o'tishning email bosqichi: kod lokal Mailpit'ga keladi (supabase/config.jsonc → local_smtp), test uni
 * Mailpit API'sidan o'qiydi — xat tashqariga chiqmaydi. `MAILPIT_URL` CI va sinov steki muhitida beriladi.
 */
type Messages = typeof uz;

function mailpit(): string {
  const url = process.env.MAILPIT_URL;
  if (!url) throw new Error("MAILPIT_URL berilmagan: email kodi testlari lokal Mailpit'siz ishlamaydi (supabase/README.md)");
  return url.replace(/\/+$/, "");
}

interface MailSummary {
  ID: string;
  Subject: string;
  Created: string;
}

/** Shu manzilga kelgan xatlar, eng yangisi birinchi. */
export async function mailsTo(email: string): Promise<MailSummary[]> {
  const response = await fetch(`${mailpit()}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
  if (!response.ok) throw new Error(`Mailpit: ${response.status}`);
  const body = (await response.json()) as { messages: MailSummary[] };
  return body.messages;
}

export async function mailText(id: string): Promise<string> {
  const response = await fetch(`${mailpit()}/api/v1/message/${id}`);
  if (!response.ok) throw new Error(`Mailpit: ${response.status}`);
  return ((await response.json()) as { Text: string }).Text;
}

/** `count` — shu manzilga kutilayotgan xatlar soni (qayta yuborishda yangisi kelguncha kutiladi). Eng yangi xatdagi kod. */
export async function signupCode(email: string, count = 1): Promise<string> {
  let latest: MailSummary | undefined;
  await expect
    .poll(async () => {
      const messages = await mailsTo(email);
      latest = messages[0];
      return messages.length;
    }, { timeout: 15_000 })
    .toBeGreaterThanOrEqual(count);
  const code = /\b([0-9]{6})\b/.exec(await mailText(latest!.ID))?.[1];
  if (!code) throw new Error("Xatda 6 raqamli kod topilmadi");
  return code;
}

/** Email kiritiladi, kod pochtadan o'qiladi va tasdiqlanadi: sahifa ma'lumotlar bosqichida qoladi. */
export async function confirmEmail(page: Page, email: string, messages: Messages = uz): Promise<void> {
  await page.getByLabel(messages.Auth.fields.email.label, { exact: true }).fill(email);
  await page.getByRole("button", { name: messages.Auth.signup.email.submit }).click();
  await expect(page.getByRole("heading", { name: messages.Auth.signup.code.title })).toBeVisible();
  await page.getByLabel(messages.Auth.signup.code.label, { exact: true }).fill(await signupCode(email));
  await page.getByRole("button", { name: messages.Auth.signup.code.submit }).click();
  await expect(page.getByText(messages.Auth.signup.details.verified)).toBeVisible();
}
