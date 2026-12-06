import { expect, type Page } from "@playwright/test";
import uz from "../../../messages/uz.json";

/** Sarlavhadagi profil menyusi tugmasi (avatar; nomi — foydalanuvchining ismi va roli). */
export const profileButton = (page: Page) => page.getByRole("banner").locator("button[aria-controls]");

/**
 * Profil menyusini ochadi. Sahifa endigina yuklangan bo'lsa, tugma hali «jonlanmagan» (hydration) bo'lishi mumkin —
 * menyu haqiqatan ochilguncha (`aria-expanded="true"`) qayta uriniladi; ochiq menyu qayta bosilmaydi.
 */
export async function openProfileMenu(page: Page): Promise<void> {
  const button = profileButton(page);
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
}

/** Profil menyusini ochadi va «Tizimdan chiqish» tugmasini bosadi. */
export async function signOutFromHeader(page: Page): Promise<void> {
  await openProfileMenu(page);
  await page.getByRole("banner").getByRole("button", { name: uz.Nav.profile.signOut }).click();
}
