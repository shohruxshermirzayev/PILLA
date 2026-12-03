# Gateway sozlamalari taklifi — TD-9 (soʻrovlar chegarasi) va TD-10 (Storage imzolash yoʻli)

Sana: 2026-12-03. Holat: **taklif. Qoʻllanmagan.** Production yoki server konfiguratsiyasi oʻzgartirilmagan. Server hali tanlanmagan ([DEPLOYMENT_GUIDE.md](../../../DEPLOYMENT_GUIDE.md), Q-01). Bu hujjat egasining infratuzilma qarori uchun tayyorlangan.

## 1. Ilovada bajarilgan qism (2026-12-03, kodda)

`apps/web/src/lib/observation/rate-limit.ts` — P moduli soʻrovlari uchun kirgan foydalanuvchi boʻyicha chegara. Hisob server xotirasida yuritiladi va sirpanuvchi oyna bilan ishlaydi.

| Qoida | Chegara | Qayerda |
|---|---|---|
| `save` | 120 / daqiqa | `POST /api/observation/answers/{id}` (429 + `Retry-After`) |
| `position` | 120 / daqiqa | videodagi joyni saqlash |
| `note` | 60 / daqiqa | qayd qoʻshish, tahrirlash, oʻchirish |
| `workflow` | 30 / daqiqa | boshlash, topshirish |
| `review` | 30 / daqiqa | baholash, qaytarish |
| `manage` | 120 / daqiqa | dars, xarita, rubrika, rozilik, holat |
| `upload` | 30 / 10 daqiqa | video yoki muqova yuklash (429) |
| `media` | 1200 / daqiqa | video va muqovani koʻrish (429) |

Chegaralar oddiy ishda urilmaydi. Masalan, avtosaqlash 1,5 soniyalik kechikish bilan daqiqasiga taxminan 40 marta ishlaydi; bu birlik testida tekshirilgan. Maqsad — tsiklda yuborilgan soʻrovlarni toʻxtatish. Brauzer testi buni amalda isbotlaydi:
- 125 ta soʻrovdan birinchi 120 tasi oʻtadi;
- qolganlari `429 rateLimited` oladi;
- boshqa foydalanuvchiga taʼsir qilmaydi.

**Bu qism nimani yopmaydi:**
1. **Bir nechta `web` nusxasi.** Har bir nusxa oʻz hisobini yuritadi. Hozirgi reja bitta konteyner, bu holatda hisob toʻgʻri.
2. **Kirmagan yoki soxta token bilan yuborilgan soʻrovlar oqimi.** Bunday soʻrovlar bazada rad etiladi, lekin ularni IP boʻyicha cheklash kerak.
3. **Supabase API'ga toʻgʻridan-toʻgʻri soʻrovlar.** Supabase API tashqariga ochiq boʻlsa, ular Next'ni chetlab oʻtadi (TD-10).

## 2. Asosiy tavsiya: Supabase API'ni tashqariga ochmaslik (TD-10 ni toʻliq yopadi)

Brauzer Supabase'ga murojaat qilmaydi:
- CSP `connect-src 'self'` (`apps/web/src/lib/security-headers.ts`);
- brauzerda Supabase mijozi yoʻq (`apps/web/AGENTS.md`);
- fayllar server orqali beriladi (D-68).

Shuning uchun Kong (Supabase shlyuzi) faqat ichki Docker tarmogʻida turishi mumkin. Unga faqat `web` konteyneri ulanadi.

```yaml
# docker-compose (taklif): Kong portini hostga chiqarmaslik
services:
  kong:
    # ports:            # olib tashlanadi — tashqi kirish yoʻq
    #   - "8000:8000"
    networks: [supabase_internal]
  web:
    environment:
      SUPABASE_URL: http://kong:8000   # ichki manzil
    networks: [supabase_internal, public]
```

**Natija:**
- Admin va modul Experti ham `/storage/v1/object/sign/...` ga brauzerdan yoki tashqi skriptdan murojaat qila olmaydi (TD-10);
- PostgREST va Auth'ga tashqaridan kirish yoʻqoladi.

**Tekshirish kerak (egasi va infratuzilma):**
- Studio va migratsiya vositalari ichki tarmoqdan yoki SSH tunnel orqali ishlaydimi;
- AI xizmati (`apps/ai`) Supabase'ga qaysi tarmoqdan ulanadi.

## 3. Muqobil (Supabase API ochiq qolsa): Kong'da imzolash yoʻlini yopish

```yaml
# kong.yml (taklif): P media bucket uchun imzolash yoʻllarini rad etish
services:
  - name: storage-v1-sign-deny
    url: http://storage:5000/
    routes:
      - name: storage-v1-sign-observation
        strip_path: false
        paths:
          - /storage/v1/object/sign/observation-media
          - /storage/v1/object/upload/sign/observation-media
    plugins:
      - name: request-termination
        config: { status_code: 403, message: "Forbidden" }
```

Kong yoʻllarni eng uzun prefiks boʻyicha tanlaydi, shuning uchun bu marshrut umumiy `/storage/v1/` dan oldin ishlaydi. Talabalar uchun imzolash allaqachon bazada yopilgan (S1, `private.po_storage_download`). Bu sozlama Admin va Expert uchun qoʻshimcha yopish hisoblanadi.

## 4. IP boʻyicha chegara (TD-9, gateway qismi)

Caddy (HTTPS) da chegara uchun qoʻshimcha modul kerak (`caddy-ratelimit`, maxsus build). Agar u qabul qilinmasa, `web` oldida nginx `limit_req` ishlatish mumkin.

```nginx
# nginx (taklif): P manzillari uchun IP boʻyicha yumshoq chegara
limit_req_zone $binary_remote_addr zone=po_api:10m rate=20r/s;
location /api/observation/ {
  limit_req zone=po_api burst=60 nodelay;   # video Range soʻrovlari portlashi uchun burst
  proxy_pass http://web:3000;
}
```

**Eslatma:** universitet tarmogʻida butun auditoriya bitta IP manzildan chiqishi mumkin. Shuning uchun IP chegarasi foydalanuvchi chegarasidan ancha yumshoq boʻlishi kerak. Auth cheklagichi ham shunday sozlangan (`signInIp`).

## 5. Qaror kerak (egasi)

| № | Qaror | Tavsiya |
|---|---|---|
| G-1 | Supabase API (Kong) tashqariga ochiladimi | Yoʻq — 2-boʻlim (TD-10 ni toʻliq yopadi) |
| G-2 | Gateway'da IP chegarasi (Caddy moduli yoki nginx) | Production oldidan, 4-boʻlim |
| G-3 | `web` bir nechta nusxada ishlaydimi | Ishlasa — umumiy hisob (Redis yoki gateway) kerak; hozircha bitta nusxa |
