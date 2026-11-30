/**
 * Server ishga tushganda bir marta bajariladi (so'rovlar qabul qilinishidan oldin).
 * Node.js'ga xos kod alohida faylda: u faqat Node.js muhitida yuklanadi.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateEnvironmentAtStartup } = await import("./instrumentation-node");
    validateEnvironmentAtStartup();
  }
}
