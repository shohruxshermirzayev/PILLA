/**
 * Ipak tolasi chizmasi: bitta uzluksiz chiziq besh bosqichni chizadi —
 * urug', qurt, pilla, g'umbak, kapalak (docs/01-mahsulot-goyasi-va-qamrov.md §4).
 *
 * Chizma beshta teng ustunga bo'lingan; har bir shakl o'z ustunining
 * markazida turadi, shunda ostidagi yozuvlar (5 ustunli to'r) shakllarga mos tushadi.
 */

export const THREAD_WIDTH = 1180;
export const THREAD_HEIGHT = 240;

const BASELINE = 150;
const COLUMN = THREAD_WIDTH / 5;

type Point = readonly [number, number];

const center = (index: number) => COLUMN * index + COLUMN / 2;

function sample(steps: number, at: (u: number) => Point): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => at(i / steps));
}

/** Shakllar orasidagi tola: to'g'ri chiziq emas, yengil to'lqin. */
function strand(fromX: number, toX: number): Point[] {
  const steps = Math.max(4, Math.round((toX - fromX) / 14));
  return sample(steps, (u) => [fromX + (toX - fromX) * u, BASELINE + 2.5 * Math.sin(2 * Math.PI * u)]);
}

/** Kapalak egri chizig'ining radiusi (T. Fay, 1989). */
function wingRadius(t: number): number {
  return Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.sin(t / 12) ** 5;
}

/** Egri chiziq tana markazidan o'tadigan burchak: tola kapalakka shu nuqtadan kiradi. */
function bodyAngle(): number {
  let low = 1.3;
  let high = 1.45;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (wingRadius(mid) > 0) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

function buildPoints(): Point[] {
  const points: Point[] = [];

  // 1. Urug': kichik halqa (bir yarim aylanish).
  const seedX = center(0);
  const seedR = 11;
  points.push(...strand(18, seedX - seedR));
  points.push(
    ...sample(36, (u) => {
      const t = Math.PI + u * 3 * Math.PI;
      return [seedX + seedR * Math.cos(t), BASELINE + seedR * Math.sin(t)];
    }),
  );

  // 2. Qurt: uchlariga qarab pasayadigan oltita bo'g'im.
  const larvaFrom = center(1) - 104;
  const larvaTo = center(1) + 104;
  points.push(...strand(seedX + seedR, larvaFrom));
  points.push(
    ...sample(108, (u) => {
      const envelope = Math.sin(Math.PI * u) ** 0.6;
      return [larvaFrom + (larvaTo - larvaFrom) * u, BASELINE - 23 * envelope * Math.abs(Math.sin(Math.PI * 6 * u))];
    }),
  );

  // 3. Pilla: uchlari umumiy, tobora torayadigan o'ramlar.
  const cocoonX = center(2);
  const cocoonRx = 86;
  const cocoonRy = 48;
  const windings = 4.5;
  points.push(...strand(larvaTo, cocoonX - cocoonRx));
  points.push(
    ...sample(200, (u) => {
      const t = u * 2 * Math.PI * windings;
      const ry = cocoonRy * (1 - 0.8 * u);
      return [cocoonX - cocoonRx * Math.cos(t), BASELINE - ry * Math.sin(t)];
    }),
  );

  // 4. G'umbak: uchlari o'tkir duk; bir tomoni yo'g'onroq.
  const pupaFrom = center(3) - 75;
  const pupaTo = center(3) + 75;
  const pupaPass = (bulge: number, forward: boolean, above: boolean) =>
    sample(40, (u) => {
      const v = forward ? u : 1 - u;
      const profile = Math.sin(Math.PI * v ** 0.72);
      return [pupaFrom + (pupaTo - pupaFrom) * v, BASELINE + (above ? -1 : 1) * bulge * profile] as const;
    });
  points.push(...strand(cocoonX + cocoonRx, pupaFrom));
  points.push(...pupaPass(35, true, true), ...pupaPass(35, false, false), ...pupaPass(12, true, true));

  // 5. Kapalak: tola tana markaziga chapdan kiradi va qanotlarni chizib, markazga qaytadi.
  const wingX = center(4);
  const wingScale = 32;
  const entry = bodyAngle();
  points.push(...strand(pupaTo, wingX));
  points.push(
    ...sample(360, (u) => {
      const t = entry - u * 2 * Math.PI;
      const r = wingRadius(t);
      return [wingX + wingScale * r * Math.sin(t), BASELINE - wingScale * r * Math.cos(t)];
    }),
  );

  return points;
}

/** SVG `d` atributi. Sof hisob: bir marta, serverda hisoblanadi. */
export function buildThreadPath(): string {
  return buildPoints()
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join("");
}
