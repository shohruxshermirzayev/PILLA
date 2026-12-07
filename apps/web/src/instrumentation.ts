import type { Instrumentation } from "next";

/**
 * Server ishga tushganda bir marta bajariladi (so'rovlar qabul qilinishidan oldin).
 * Node.js'ga xos kod alohida faylda: u faqat Node.js muhitida yuklanadi.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { installJsonLogging, validateDeploymentAtStartup, validateEnvironmentAtStartup } = await import("./instrumentation-node");
    installJsonLogging();
    validateEnvironmentAtStartup();
    validateDeploymentAtStartup();
  }
}

/**
 * Serverdagi kutilmagan xatolar (sahifa, server amali, API marshruti) — bitta qatorli jurnal yozuvi `request_error`.
 * Xato kuzatuvi shu yozuvlar bo'yicha (docs/deploy/MONITORING.md). Xato matni, so'rov manzili (unda id bo'lishi mumkin),
 * cookie va IP yozilmaydi: faqat marshrut shabloni, turi, xato nomi va `digest` (foydalanuvchiga ko'rsatilgan raqam bilan
 * bir xil — murojaat qilganda topish uchun).
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const digest = typeof error === "object" && error && "digest" in error ? String((error as { digest: unknown }).digest) : "";
  const name = error instanceof Error ? error.name : typeof error;
  console.error(
    `[pilla-web] request_error route=${context.routePath} type=${context.routeType} method=${request.method} error=${name}${digest ? ` digest=${digest}` : ""}`,
  );
};
