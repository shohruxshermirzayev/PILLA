# PILLA — agentlar holati

Faqat koordinator yozadi: `/Users/macbook/Dev/PILLA-wt/_status/` dagi jonli holat fayllari va `events.log` dan yig'iladi, har hodisadan keyin darhol ([docs/PARALLEL_AGENTS_PLAN.md](docs/PARALLEL_AGENTS_PLAN.md) 10.3).

**Oxirgi yangilanish:** 2026-11-30 23:02 (+05:00) — koordinator qayta ishga tushdi (K-01, avvalgi sessiya muhit izolyatsiyasi xatosi sababli to'xtatilgan); uchala agent 22:58 da boshladi: DB (DB-01), WEB (WEB-01), AI (AI-01)

| Agent | Model | Worktree | Branch @ commit | Joriy vazifa | Oxirgi faollik | Commitlar (develop'dan keyin) | Commit qilinmagan | Oxirgi tekshiruv | Ochiq xatolar | Qaytarilgan | Qolgan vazifalar |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Koordinator | Opus | `/Users/macbook/Dev/PILLA` | develop @ 8c4385f | K-01 monitoring | 22:57 (START, qayta) | — | 0 | status.sh 22:58 — ogohlantirish yo'q | 0 | — | K-02 … K-06 |
| DB | Sonnet | `/Users/macbook/Dev/PILLA-wt/db` | agent/db @ 5e96ce3 | DB-01 — RETURNED; DB-02 IN_PROGRESS | 23:00 (TASK_DONE) | 1 | 0 | PGlite 328/328, shared 206 | 0 | 1 | DB-01 … DB-05 |
| WEB | Sonnet | `/Users/macbook/Dev/PILLA-wt/web` | agent/web @ 09400c9 | WEB-01 (pilla-check web) | 23:02 (HEARTBEAT) | 0 | ? | birlik 213/213, typecheck, i18n | 0 | 0 | WEB-01 … WEB-07 |
| AI | Sonnet | `/Users/macbook/Dev/PILLA-wt/ai` | agent/ai @ d0676a9 | AI-01 — IN_REVIEW; keyingi AI-02 | 23:01 (TASK_DONE) | 1 | 0 | ruff OK, pytest 112/112 | 0 | 0 | AI-01 … AI-05 |

## Tizim

| Vaqt | Bo'sh xotira | Swap | Holat |
|---|---|---|---|
| 2026-11-30 21:49 | 60% | 566 MB | OK |
| 2026-11-30 22:50 | 58% | 502 MB | OK (`pilla-sysmon --watch 300` fonda) |
| 2026-11-30 22:58 | 57% | 494 MB | OK (qayta ishga tushirishda sysmon yangidan fonda) |

## Xatolar jurnali

| Sana | Agent | Vazifa | Xato | Holat | Qanday hal bo'ldi |
|---|---|---|---|---|---|
| 2026-11-30 23:10 | DB | DB-01 | Review: tugatilgan seans JWT'si 1 soat amal qiladi | ochiq | — |
| 2026-11-30 23:12 | WEB | — | `events.log` qayta yozildi (qator tahrirlandi, `>>` emas) | xabar berildi | `_status/koordinator.md` |

## Oxirgi hodisalar

```
2026-11-30T17:49:42Z koordinator START K-01 develop@09400c9 model=opus
2026-11-30T17:57:39Z koordinator START K-01 develop@8c4385f model=opus (qayta ishga tushirish)
2026-11-30T17:58:06Z db START DB-01 agent/db@09400c9 model=sonnet
2026-11-30T17:58:28Z web START WEB-01 agent/web@09400c9 model=sonnet
2026-11-30T22:58:54+05:00 ai START AI-01 agent/ai@09400c9 model=sonnet
2026-11-30T18:00:45Z db TASK_DONE DB-01 5e96ce3 checks=all-green pglite=328/328(+31 skip) shared=206
2026-11-30T18:00:50Z db START DB-02 agent/db@5e96ce3 model=sonnet
2026-11-30T23:01:58+05:00 ai TASK_DONE AI-01 d0676a9 checks=all-green
2026-11-30T18:02:10Z web HEARTBEAT WEB-01 - birlik 213/213, typecheck, i18n yashil; pilla-check web boshlanmoqda
2026-11-30T18:02:32Z koordinator RETURNED DB-01 5e96ce3 sabab=tugatilgan-seans-JWT-1-soat-ishlaydi (batafsil: _status/koordinator.md)
2026-11-30T18:03:28Z db CHECK_FAIL DB-02 - rls-defaults private jadvallar ro'yxati (known_devices) — tuzatilmoqda
2026-11-30T23:03:50+05:00 ai TASK_DONE AI-02 0bbbf69 checks=all-green
```
