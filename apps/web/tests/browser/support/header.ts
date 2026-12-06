import type { Page } from "@playwright/test";
import uz from "../../../messages/uz.json";

/**
 * Sarlavhadagi profil menyusini ochadi (kompyuterda — «Mening hisobim», tor ekranda — «Menyu»; ikkalasi bitta tugma)
 * va «Chiqish» tugmasini bosadi.
 */
export async function signOutFromHeader(page: Page): Promise<void> {
  const header = page.getByRole("banner");
  await header.getByRole("button", { name: new RegExp(`^(${uz.Nav.account}|${uz.Nav.menu})$`) }).click();
  await header.getByRole("button", { name: uz.Account.signOut }).click();
}
// sinov Sun Dec  6 13:24:15 +05 2026
// sinov2
// sinov3 offline
