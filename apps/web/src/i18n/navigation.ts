import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/**
 * Til prefiksini o'zi qo'shadigan navigatsiya vositalari.
 * Ilova ichida `next/link` va `next/navigation` o'rniga shular ishlatiladi.
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
