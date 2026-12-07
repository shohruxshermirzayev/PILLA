# PILLA web (Next.js) — ishchi/sinov serveri konteyneri (docs/deploy/DEPLOY-RUNBOOK.md).
#
#   docker build -f apps/web/Dockerfile -t pilla-web .        # repozitoriy ildizidan
#
# Natija — Next.js "standalone" yig'ishi: faqat ishga tushirish uchun kerakli fayllar, to'liq node_modules yo'q.
# Tasvirda hech qanday sir yo'q: barcha sozlamalar ishga tushirishda muhit o'zgaruvchilaridan (src/lib/env.ts).
# NestJS (apps/api) bu tasvirga kirmaydi va ishchi serverda ishlatilmaydi.

ARG NODE_IMAGE=node:24.22.1-bookworm-slim

FROM ${NODE_IMAGE} AS build
# Ochiq (sir bo'lmagan) qiymatlar: oldindan tayyorlanadigan robots.txt, sitemap.xml, kanonik va hreflang manzillari shu
# bilan yoziladi (src/lib/seo.ts). Faqat DEPLOY_ENV=production yig'ishi qidiruv tizimiga ochiq; boshqasi — noindex.
# Ishga tushishda ham xuddi shu qiymatlar berilishi kerak (compose.yml buni ta'minlaydi).
ARG SITE_URL=http://localhost:3000
ARG DEPLOY_ENV=
ENV SITE_URL=${SITE_URL} \
    DEPLOY_ENV=${DEPLOY_ENV}
ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_OUTPUT_STANDALONE=1 \
    CI=1
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@pilla/web..."
RUN pnpm --filter @pilla/shared build && pnpm --filter @pilla/web build

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    LOG_FORMAT=json
WORKDIR /app
# Standalone server va statik fayllar. Joylash sozlamasi ishga tushishda tekshiriladi (src/lib/deploy-check.ts):
# xato bo'lsa konteyner ishga tushmaydi, jurnalda `deploy_check` qatorlari.
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "apps/web/server.js"]
