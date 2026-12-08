# PILLA AI xizmati (FastAPI) — ishchi/sinov serveri konteyneri (docs/deploy/AI-GEMINI-FREE.md).
#
#   docker build -f apps/ai/Dockerfile -t pilla-ai .          # repozitoriy ildizidan
#
# Tasvirda kalit yo'q: GEMINI_API_KEY va AI_INTERNAL_SECRET ishga tushirishda beriladi. Pullik provayderlar sukut bo'yicha
# taqiqlangan (AI_ALLOW_PAID_PROVIDERS=false). Xizmat faqat ichki tarmoqda: unga faqat web konteyneri murojaat qiladi.

FROM python:3.12.13-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONPATH=/app/src \
    AI_HOST=0.0.0.0 \
    AI_PORT=8000 \
    LOG_FORMAT=json \
    AI_USAGE_DB_PATH=/data/ai-usage.sqlite3
WORKDIR /app
# To'lov cheki uchun lokal OCR (receipts/): chek tashqi xizmatga yuborilmaydi. Python paketi emas — tizim vositalari.
RUN apt-get update \
  && apt-get install -y --no-install-recommends \
       tesseract-ocr tesseract-ocr-eng tesseract-ocr-rus tesseract-ocr-uzb tesseract-ocr-uzb-cyrl poppler-utils \
  && rm -rf /var/lib/apt/lists/*
COPY apps/ai/requirements-lock.txt ./
# Lokdagi test vositalari (pytest, ruff) ishchi tasvirga kirmaydi.
RUN grep -viE '^(pytest|ruff|iniconfig|pluggy|pygments)==' requirements-lock.txt > requirements-runtime.txt \
  && pip install --no-deps -r requirements-runtime.txt \
  && useradd --uid 10002 --create-home --shell /usr/sbin/nologin pilla \
  && mkdir -p /data && chown pilla:pilla /data
COPY apps/ai/src ./src
USER pilla
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD ["python", "-c", "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/ai/health', timeout=4).status == 200 else 1)"]
CMD ["python", "-m", "pilla_ai"]
