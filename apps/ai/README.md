# apps/ai — PILLA AI xizmati

Python FastAPI xizmati (D-27): provayder qatlami, matn yaratish (`/ai/generate`) va **ko'p agentli mentor** (`/ai/mentor`: orkestrator, 7 mutaxassis, Auditor — [docs/AI_MULTI_AGENT_ARCHITECTURE.md](../../docs/AI_MULTI_AGENT_ARCHITECTURE.md)). RAG (bazadagi bilim manbalari) hali yo'q.

**To'lovli provayderlar (Claude, OpenAI, Gemini) jonli API bilan tekshirilmagan — kalitlar kerak (B-07, Q-04); ularni yoqish egasining qarori.** Testlar provayder o'rniga lokal soxta serverlar va hujjat fixture'lari bilan ishlaydi. Mentor **bepul lokal model (Ollama)** bilan jonli sinalgan: [docs/MENTOR-LIVE-CHECK.md](docs/MENTOR-LIVE-CHECK.md). Hujjatga muvofiqlik holati — pastdagi "Adapterlarning hujjatga muvofiqligi (AI-08)" bo'limida.

## Tuzilishi

| Fayl | Vazifasi |
|---|---|
| [src/pilla_ai/providers/base.py](src/pilla_ai/providers/base.py) | Barcha provayderlar bajaradigan shartnoma: so'rov, javob, oqim hodisalari, xato turlari |
| [providers/claude.py](src/pilla_ai/providers/claude.py), [openai.py](src/pilla_ai/providers/openai.py), [gemini.py](src/pilla_ai/providers/gemini.py) | Adapterlar (qobiq) |
| [providers/fake.py](src/pilla_ai/providers/fake.py) | Soxta provayder: testlar va kalitsiz lokal ish uchun |
| [providers/ollama.py](src/pilla_ai/providers/ollama.py) | Ollama adapteri (lokal, bepul, kalitsiz): native `POST /api/chat`, `stream:false` va NDJSON oqim, `think:false`, tokenlar `prompt_eval_count`/`eval_count` dan; model topilmasa (404) `not_configured` |
| [gateway.py](src/pilla_ai/gateway.py) | Vaqt chegarasi, cheklangan qayta urinish, zaxira provayder, chaqiruvlar qaydi |
| [config.py](src/pilla_ai/config.py), [registry.py](src/pilla_ai/registry.py) | Sozlamalar va ulardan shlyuzni yig'ish |
| [internal_auth.py](src/pilla_ai/internal_auth.py) | Next.js ↔ AI ichki autentifikatsiyasi (HMAC imzo, vaqt, nonce); shartnoma — shu fayl hujjati |
| [limits.py](src/pilla_ai/limits.py) | Foydalanuvchi bo'yicha tezlik chegarasi, kunlik token/pul budjeti, taxminiy narx; saqlash `UsageStore` interfeysi (hozir xotirada) |
| [generate.py](src/pilla_ai/generate.py) | `POST /ai/generate` va SSE oqimi `POST /ai/generate/stream` (faqat imzolangan so'rov; javobda `official: false`, haqiqiy provayder/model, `fallback_used`) |
| [tasks.py](src/pilla_ai/tasks.py), [prompt_drafts.py](src/pilla_ai/prompt_drafts.py) | Vazifa turlari (9 agent: orkestrator, 7 mutaxassis, Auditor) va versiyali promptlar ro'yxati. Holatlar: `placeholder` → `draft` (AI-07 qoralama: rol, chegara, chiqish formati, Expert uchun `review_note`) → `approved`. Ishchi chaqiruvda faqat `approved` (`PromptNotApproved`); yagona istisno — lokal/sinov rejimida `AI_ALLOW_DRAFT_PROMPTS` (`for_call(..., allow_draft=True)`). Faktik o'quv mazmuni promptlarda yo'q |
| [mentor/](src/pilla_ai/mentor/) | Ko'p agentli mentor, `POST /ai/mentor` (pastdagi "Mentor" bo'limi): `schema.py` (so'rov), `routing.py` (yo'naltirish va kalit so'zli zaxira), `steps.py` (qadam topshiriqlari, daraja ko'rsatmalari), `guards.py` (baho tili, manbasiz faktlar, JSON tahlili), `orchestrator.py` (oqim), `endpoint.py` |
| [sources.py](src/pilla_ai/sources.py) | Manba va iqtibos (AI-09): so'rovda ixtiyoriy `sources` (`id`, `title`, `excerpt`); javobda `citations`, `unknown_citations`, `grounded`; `Retriever` interfeysi va xotiradagi amalga oshirish (faqat test/lokal) |
| [pii.py](src/pilla_ai/pii.py) | Shaxsiy ma'lumotni (email, telefon, passport, berilgan ismlar) provayderga yuborishdan oldin almashtirish; standart **o'chiq** (`AI_PII_SCRUB_ENABLED`), to'liq anonimlashtirish emas |
| [main.py](src/pilla_ai/main.py) | FastAPI ilovasi: `GET /ai/health` va yuqoridagi manzillar |

## Ishga tushirish

Talab: Python 3.12.

```bash
cd apps/ai
python3.12 -m venv .venv && . .venv/bin/activate
pip install --no-deps -r requirements-lock.txt

ruff check . && ruff format --check .   # lint va format
pytest                                   # testlar (tarmoq va kalit kerak emas)

PYTHONPATH=src python -m pilla_ai        # http://127.0.0.1:8000/ai/health
```

## Sozlamalar

Muhit o'zgaruvchilari (namuna: repozitoriy ildizidagi `.env.example`). Hech biri berilmasa xizmat ishga tushadi, lekin AI so'rovlariga tayyor emas (`ready: false`). Tanlangan provayder uchun kalit yoki model berilmagan bo'lsa xizmat ishga tushmaydi.

| Nom | Izoh |
|---|---|
| `AI_PRIMARY_PROVIDER`, `AI_FALLBACK_PROVIDER` | `claude`, `openai`, `gemini` yoki `ollama` (lokal). Zaxira ixtiyoriy va asosiydan farq qilishi shart |
| `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | Kalitlar. Faqat shu xizmat muhitida; repozitoriyga, jurnalga va javoblarga chiqmaydi |
| `AI_CLAUDE_MODEL` | Standart: `claude-opus-5-5` |
| `AI_OPENAI_MODEL`, `AI_GEMINI_MODEL` | Majburiy (standart qiymat yo'q) |
| `AI_OLLAMA_MODEL` | Ollama tanlansa majburiy (masalan `qwen3.5:9b`; `ollama list` dagi nom). Kalit kerak emas |
| `AI_OLLAMA_URL` | Standart `http://127.0.0.1:11434` (faqat `http(s)://`) |
| `AI_OLLAMA_THINK` | `off` (standart: fikrlaydigan modelda fikrlash o'chiriladi, javob toza), `on`, `auto` (maydon yuborilmaydi) |
| `AI_TIMEOUT_SECONDS`, `AI_MAX_RETRIES` | Standart: 60 soniya, 2 marta |
| `AI_HOST`, `AI_PORT` | Standart: `127.0.0.1`, `8000` |
| `AI_INTERNAL_SECRET` | Next.js serveri bilan umumiy sir (kamida 32 belgi). Berilmasa himoyalangan manzillar yopiq (`503`) |
| `AI_RATE_LIMIT_PER_MINUTE`, `AI_DAILY_TOKEN_BUDGET`, `AI_DAILY_COST_BUDGET_USD` | Ixtiyoriy chegaralar (foydalanuvchi bo'yicha). Pul budjeti narxlarsiz ishlamaydi |
| `AI_PRICE_INPUT_PER_MTOK_USD`, `AI_PRICE_OUTPUT_PER_MTOK_USD` | Million token narxi (USD), faqat birga; qiymatni egasi beradi, kodda yo'q. Berilmasa taxminiy narx yo'q |
| `AI_MAX_BODY_BYTES` | So'rov tanasining yuqori chegarasi, standart 1 MiB; oshsa `413` (imzo hisoblanmaydi) |
| `AI_PII_SCRUB_ENABLED` | Standart `false`. Yoqish Q-02 (huquqshunos xulosasi) va B-05 dan keyin |
| `AI_ALLOW_FAKE_PROVIDER` | `true` bo'lsa soxta provayderni tanlash mumkin (faqat test va lokal ish) |
| `AI_ALLOW_DRAFT_PROMPTS` | Standart `false`. `true` — mentor Expert tasdiqlamagan **qoralama** promptlar bilan ishlaydi; faqat asosiy va zaxira provayder lokal (`ollama`, `fake`) bo'lsa ruxsat (aks holda xizmat ishga tushmaydi). Har javobda `prompt_status: "draft"` va `prompt_note`; `/ai/health` da `draft_prompts_allowed` |

Mentorni lokal model bilan ishga tushirish (bepul, kalitsiz; Ollama o'rnatilgan va model yuklab olingan bo'lsa):

```bash
AI_PRIMARY_PROVIDER=ollama AI_OLLAMA_MODEL=qwen3.5:9b AI_ALLOW_DRAFT_PROMPTS=true \
AI_TIMEOUT_SECONDS=300 AI_INTERNAL_SECRET=<kamida-32-belgi> PYTHONPATH=src python -m pilla_ai

PYTHONPATH=src python scripts/mentor_live_check.py --model qwen3.5:9b   # 4 savolli jonli tekshiruv
```

## Mentor (`POST /ai/mentor`)

Imzolangan so'rov (`/ai/generate` dagidek: `internal_auth`, tana chegarasi, tezlik/budjet). Tana: `question` (majburiy), `level` (`beginner` | `intermediate` | `advanced`, standart `intermediate`), ixtiyoriy `attachments` (`kind`: `text` | `document` — Next.js ajratib olgan matn | `image`), `sources` (AI-09 dagidek), `max_output_tokens`, `known_names`. Noma'lum maydon (`grade`, `official`, `model`...) — `422`.

Oqim:
1. **Orkestrator** savolni 1–2 mutaxassisga yo'naltiradi (model cheklangan JSON qaytaradi; o'qilmasa yoki ro'yxatdan tashqari nom bo'lsa — deterministik kalit so'z bo'yicha zaxira, `route.method: "keywords"`). Mutaxassislar: `linguistics`, `methodology`, `lesson_plan`, `test_exam`, `video_analysis`, `research`, `portfolio_project`.
2. **Mutaxassis** javob beradi; ikkinchi agent bo'lsa, orkestrator unga asosiy qoralamani beradi va u o'z sohasi bo'yicha to'ldiradi (agentlar bevosita emas, orkestrator orqali).
3. **Kod tekshiruvi**: baho/ball iboralari (`Baho: 4`, `85/100`, `ishingizga 90 ball`; rubrika gaplari emas), iqtiboslar (`sources.py`: `grounded`, `unknown_citations`), manba berilgan holda iqtibossiz fakt-gaplar (`unsourced_claims`).
4. **Auditor** JSON xulosa beradi (`accept` / `revise` / `reject`; o'qilmasa bir marta qayta so'raladi, yana o'qilmasa `unparsed`): aniqlik, manbasiz faktlar, baho tili, xavfsizlik, darajaga moslik. Manba berilmagan so'rovda Auditorning faqat "manbasiz" izohi tuzatish tsiklini boshlamaydi (tuzatib bo'lmaydi — ogohlantirish bo'lib qoladi).
5. Tuzatish kerak bo'lsa asosiy agent tuzatadi — **ko'pi bilan 2 tsikl**. Hal bo'lmasa javob `warnings` bilan qaytadi, `audit.needs_human_review: true` (Expert/Admin navbati hali yo'q).
6. Yakuniy himoya: javobda baho/ball qolsa — xavfsiz matn (`grade_guard: "replaced"`). Savolda baho so'ralsa (`grade_request: true`) agentlarga baho bermaslik ko'rsatmasi qo'shiladi.

Javob: `answer`, `agents_used`, `route` (`agents`, `method`, `reason`), `audit` (`verdict`, `issues`, `cycles`, `resolved`, `needs_human_review`, `history`), `warnings`, `citations`, `unknown_citations`, `grounded`, `unsourced_claims`, `confidence`, `open_questions`, `grade_request`, `grade_guard`, `attachments` (har biri `used` yoki `unsupported_attachment`), `provider`, `model`, `fallback_used`, **`official: false`**, `disclaimer` (AI mutaxassisni almashtirmaydi), `prompt_status` (`draft` | `approved`), `prompt_note`, `prompt_versions`, `usage`, `estimated_cost_usd`, `timings` (har qadam: agent, provayder, model, kechikish, tokenlar), `request_id`.

Xatolar: `503 ai_not_ready`, `503 prompt_not_approved` (promptlar tasdiqlanmagan va `AI_ALLOW_DRAFT_PROMPTS` o'chiq — provayderga hech narsa yuborilmaydi), `429`, `502 provider_unavailable` (bajarilgan qadamlar sarfi budjetga yoziladi). Jurnal (`pilla_ai.mentor`): har qadam — agent, qadam, provayder, model, kechikish, tokenlar, audit xulosasi; foydalanuvchi matni yozilmaydi.

Cheklovlar (hozircha):
- **Promptlar va qadam topshiriqlari ([mentor/steps.py](src/pilla_ai/mentor/steps.py)) QORALAMA** — Expert tasdig'i kerak; ishchi muhitda tasdiqlanmaguncha mentor `503 prompt_not_approved` qaytaradi.
- **Rasm tahlili yo'q**: provayder shartnomasi faqat matn. Rasm ilovasi qabul qilinadi, lekin modelga yuborilmaydi va `unsupported_attachment` deb aytiladi (Ollama modeli rasmni qo'llasa ham — shartnoma kengaytirilmaguncha).
- Bir so'rov 3–11 model chaqiruvi: lokal 9B modelda bir necha daqiqa (jonli natijalar — [docs/MENTOR-LIVE-CHECK.md](docs/MENTOR-LIVE-CHECK.md)). Oqim (SSE) va umumiy vazifa muddati yo'q; har chaqiruvga `AI_TIMEOUT_SECONDS`.
- Baho tili va "manbasiz gap" tekshiruvi — qoidaga asoslangan (regex): to'liq emas; faktlar to'g'riligini tekshirmaydi.
- `agent_tasks` / `agent_messages` jadvallari va inson navbati hali yo'q: qadamlar faqat javobda va jurnalda.

## Ma'lum cheklovlar

- **Uzilgan oqim sarfi hisobga olinmaydi.** SSE oqimi o'rtasida uzilsa yoki mijoz ketsa, provayder qisman qancha token sarflagani shlyuzdan bizga kelmaydi: budjetga hech narsa yozilmaydi (band qilingan miqdor qaytariladi). Urinishning o'zi tezlik chegarasida hisoblanadi. Shlyuz qisman sarfni bersa, shu yerda yoziladi.
- **Budjet band qilish xotirada, bitta jarayon uchun.** Bir nechta nusxa yoki qayta ishga tushish holatida umumiy saqlash (baza) kerak.
- Mijoz oqim boshlanishidan oldin uzilsa band qilingan miqdor qaytmasligi mumkin (kichik istisno; bazaga o'tilganda muddatli band qilish qo'shiladi).

## Adapterlarning hujjatga muvofiqligi (AI-08)

2026-12-01 da rasmiy hujjat sahifalari o'qildi (jonli so'rov yuborilmadi). Testlar: [tests/test_provider_docs.py](tests/test_provider_docs.py) (fixture manbalari fayl boshida), umumiy shartnoma — `tests/test_contract.py`.

| Provayder | Hujjat bilan tasdiqlangan | Tasdiqlanmagan (jonli sinov kerak, B-07) |
|---|---|---|
| Claude | `POST /v1/messages`, `anthropic-version`, so'rov maydonlari, javob namunasi, barcha `stop_reason` qiymatlari, SSE ketma-ketligi (`ping`, kumulyativ `output_tokens`), oqim ichidagi `error` hodisasi, xato jadvali | Kalit sarlavhasi: hujjatda `x-api-key` va `Authorization: Bearer` ikkalasi ham uchraydi; SDK qaysini yuborishi versiyaga bog'liq |
| OpenAI | `POST /v1/chat/completions`, `Authorization: Bearer`, `max_completion_tokens`, `stream_options.include_usage`, `system` roli, `finish_reason` qiymatlari, birinchi chunk, xato jadvali | To'liq javob JSON namunasi, oxirgi usage chunk va xato tanasi namunasi hujjatda topilmadi (fixture'lar hujjatdagi maydon nomlaridan tuzilgan); yangi loyihalar uchun hujjat Responses API'ni tavsiya qiladi |
| Gemini | Yo'l `/v1beta/models/{model}:generateContent` va `:streamGenerateContent`, `finishReason` va `usageMetadata` maydon nomlari, `modelVersion` | Asosiy URL, `x-goog-api-key` va `alt=sse` ning aynan generateContent uchun ekani, so'rov tanasi (`contents`, `systemInstruction`, `generationConfig.maxOutputTokens`) va javob/SSE namunasi: o'qilgan sahifalarda faqat Interactions API namunalari bor (snake_case maydonlar) |

AI-08 da topilgan va tuzatilgan nuqson: Claude oqimi ichidagi `overloaded_error` hodisasi (HTTP 200) `invalid_request` deb tasniflanardi (qayta urinish/zaxira ishlamasdi); endi `unavailable`.

## Manba va iqtibos (AI-09)

- So'rov: `sources` (ko'pi bilan 20; `id` takrorlanmaydi). Berilsa, ular tizim ko'rsatmasiga ma'lumot sifatida qo'shiladi va modeldan har faktga `[manba:<id>]` qo'yish so'raladi.
- Javob: `citations` (berilgan manbalardan ko'rsatilganlari), `unknown_citations` (berilmagan id — **rad etilmaydi, belgilanadi**), `grounded`. `grounded: true` faqat manba berilgan, kamida bitta to'g'ri iqtibos bor va noma'lum id yo'q bo'lsa. Manba berilmasa doim `false`.
- **Bu faktlarning to'g'riligini tekshirmaydi**: model iqtibos qo'yib ham xato aytishi mumkin; manba mazmuniga mosligini Auditor-agent/Expert tekshiradi.
- **Hali yo'q:** bazadagi `kb_*` jadvallari, embedding va vektor qidiruv. `Retriever` — shunga tayyor interfeys; `InMemoryRetriever` oddiy so'z kesishuvi bo'yicha ishlaydi (semantik emas), ishchi muhit uchun emas. Hozir manbalarni chaqiruvchi (Next.js) beradi.
- Oqimda iqtibos tekshiruvi yakuniy `done` hodisasida (butun matn bo'yicha); bo'laklarda yo'q.

## Qoidalar

1. **Kalitlar faqat serverda.** Kodga, testga va hujjatga haqiqiy kalit yozilmaydi; CI'dagi skaner (`tools/ci/scan-secrets.mjs`) taniqli kalit ko'rinishlarini ushlaydi.
2. **Halollik.** Javobni qaysi provayder va model bergani, zaxira ishlatilgani natijada ko'rsatiladi. Provayder ishlamasa aniq xato qaytadi; javob o'ylab topilmaydi va boshqa model javobi yashirincha berilmaydi.
3. **Zaxiraga faqat provayder ishlamaganda o'tiladi** (vaqt tugashi, nosozlik, tezlik chegarasi, kalit xatosi). Noto'g'ri so'rov va rad javobi zaxiraga o'tishga asos emas. Oqim boshlangach boshqa modelga o'tilmaydi.
4. **Qayta urinishni faqat shlyuz boshqaradi**: adapterlarda va SDK'da qayta urinish o'chiq.
5. **Provayder xato matni foydalanuvchiga chiqmaydi**: faqat umumiy xato turi.
6. **Yangi provayder** — `Provider` shartnomasini bajaradigan adapter va `tests/support/backends.py` dagi "provayder tomoni"; shundan keyin barcha shartnoma testlari unga ham qo'llanadi (Ollama: kalitsiz — kalit sarlavhasi yuborilmasligi tekshiriladi; API'da rad javobi tugash sababi yo'q — shu test o'tkazib yuboriladi).
7. Tashqi telemetriya yo'q (D-21).
8. **To'lovli provayderni yoqish va promptlarni tasdiqlash — egasi va Expert qarori.** Qoralama promptlar to'lovli provayderga yuborilmaydi (sozlama tekshiruvi).
