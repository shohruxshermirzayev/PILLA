// M1: lokal Supabase to'plami supabase/config.jsonc dagi qoidalar bilan ishlayotganini tekshiradi
// (docs/M1_REPORT.md). `supabase start` dan keyin ishga tushiriladi:
//
//   node tools/ci/supabase-stack-check.mjs
//
// Tekshiruvlar sozlamani o'qimaydi, balki xizmatlarning haqiqiy javobini sinaydi: ochiq ro'yxatdan
// o'tish rad etiladimi, qisqa parol qabul qilinmaydimi, TOTP ishlaydimi va hokazo.
// Yaratilgan sinov hisoblari oxirida o'chiriladi. Kalitlar chop etilmaydi.
import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';

const env = { ...process.env, DO_NOT_TRACK: '1', SUPABASE_TELEMETRY_DISABLED: '1' };
const status = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { env, encoding: 'utf8' }));

const api = status.API_URL;
// Yangi turdagi kalitlar bo'lsa o'shalar, bo'lmasa eski JWT kalitlar.
const publicKey = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
const secretKey = status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;
if (!api || !publicKey || !secretKey) {
  console.log('::error title=supabase-stack-check::`supabase status` kerakli qiymatlarni bermadi');
  process.exit(1);
}

const results = [];
const createdUsers = [];

async function call(path, { method = 'GET', key = publicKey, token, body } = {}) {
  const response = await fetch(`${api}${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${token ?? key}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    // JSON bo'lmagan javob (masalan, shlyuz xatosi) holat kodi bilan baholanadi.
  }
  return { status: response.status, json, text };
}

async function check(name, run) {
  try {
    const detail = await run();
    results.push({ name, ok: true, detail });
    console.log(`OK    ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (error) {
    results.push({ name, ok: false, detail: error.message });
    console.log(`XATO  ${name} — ${error.message}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

// RFC 6238 (TOTP, HMAC-SHA1, 30 soniya, 6 raqam): ikki bosqichli kirishni oxirigacha sinash uchun.
function totp(base32Secret, time = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const char of base32Secret.replace(/=+$/, '').toUpperCase()) {
    bits += alphabet.indexOf(char).toString(2).padStart(5, '0');
  }
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => Number.parseInt(byte, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 30_000)));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code = (digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000;
  return String(code).padStart(6, '0');
}

const suffix = randomBytes(6).toString('hex');
const email = (label) => `m1-${label}-${suffix}@example.test`;
const strongPassword = `Pilla-${randomBytes(9).toString('base64url')}`;

async function createUser(label, { password = strongPassword, confirmed = true } = {}) {
  const response = await call('/auth/v1/admin/users', {
    method: 'POST',
    key: secretKey,
    body: { email: email(label), password, email_confirm: confirmed },
  });
  if (response.status === 200 && response.json?.id) createdUsers.push(response.json.id);
  return response;
}

async function signIn(label, password = strongPassword) {
  return call('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email: email(label), password },
  });
}

await check('Auth sozlamalari: ochiq ro\'yxat o\'chiq, email tasdiqlash majburiy, SMS va anonim kirish yo\'q', async () => {
  const { status: code, json } = await call('/auth/v1/settings');
  expect(code === 200, `holat kodi ${code}`);
  expect(json.disable_signup === true, 'disable_signup true emas');
  expect(json.mailer_autoconfirm === false, 'mailer_autoconfirm false emas');
  expect(json.external?.email === true, 'email provayderi yoqilmagan');
  expect(json.external?.phone === false, 'telefon provayderi o\'chirilmagan');
  expect(json.external?.anonymous_users === false, 'anonim kirish o\'chirilmagan');
});

await check('Ochiq ro\'yxatdan o\'tish rad etiladi', async () => {
  const { status: code, json } = await call('/auth/v1/signup', {
    method: 'POST',
    body: { email: email('signup'), password: strongPassword },
  });
  expect(code >= 400 && code < 500, `holat kodi ${code}`);
  expect(json?.error_code === 'signup_disabled', `xato kodi: ${json?.error_code}`);
  return `HTTP ${code}, ${json.error_code}`;
});

await check('Ochiq kalit bilan boshqaruv manziliga kirib bo\'lmaydi', async () => {
  const { status: code } = await call('/auth/v1/admin/users');
  expect(code === 401 || code === 403, `holat kodi ${code}`);
  return `HTTP ${code}`;
});

await check('10 belgidan qisqa parol qabul qilinmaydi', async () => {
  const { status: code, json } = await createUser('short', { password: 'Ab1-xyz9q' });
  expect(code === 422, `holat kodi ${code}`);
  expect(json?.error_code === 'weak_password', `xato kodi: ${json?.error_code}`);
  return `HTTP ${code}, ${json.error_code}`;
});

await check('Server (maxfiy kalit bilan) hisob yarata oladi', async () => {
  const { status: code, json } = await createUser('active');
  expect(code === 200 && json?.id, `holat kodi ${code}: ${json?.error_code ?? ''}`);
});

await check('Tasdiqlanmagan email bilan kirib bo\'lmaydi', async () => {
  const created = await createUser('unconfirmed', { confirmed: false });
  expect(created.status === 200, `hisob yaratilmadi: ${created.status}`);
  const { status: code, json } = await signIn('unconfirmed');
  expect(code === 400, `holat kodi ${code}`);
  expect(json?.error_code === 'email_not_confirmed', `xato kodi: ${json?.error_code}`);
  return `HTTP ${code}, ${json.error_code}`;
});

let session = null;
await check('Parol bilan kirish ishlaydi', async () => {
  const { status: code, json } = await signIn('active');
  expect(code === 200 && json?.access_token, `holat kodi ${code}: ${json?.error_code ?? ''}`);
  session = json;
});

await check('Noto\'g\'ri parol rad etiladi', async () => {
  const { status: code, json } = await signIn('active', `${strongPassword}x`);
  expect(code === 400, `holat kodi ${code}`);
  expect(json?.error_code === 'invalid_credentials', `xato kodi: ${json?.error_code}`);
});

await check('TOTP: omil qo\'shiladi va kod bilan tasdiqlanadi (aal2)', async () => {
  expect(session, 'seans yo\'q');
  const token = session.access_token;
  const enrolled = await call('/auth/v1/factors', {
    method: 'POST',
    token,
    body: { factor_type: 'totp', friendly_name: 'm1-tekshiruv' },
  });
  expect(enrolled.status === 200 && enrolled.json?.totp?.secret, `omil qo'shilmadi: ${enrolled.status} ${enrolled.json?.error_code ?? ''}`);
  const factorId = enrolled.json.id;
  const challenge = await call(`/auth/v1/factors/${factorId}/challenge`, { method: 'POST', token });
  expect(challenge.status === 200 && challenge.json?.id, `chaqiruv yaratilmadi: ${challenge.status}`);
  const wrong = await call(`/auth/v1/factors/${factorId}/verify`, {
    method: 'POST',
    token,
    body: { challenge_id: challenge.json.id, code: '000000' === totp(enrolled.json.totp.secret) ? '111111' : '000000' },
  });
  expect(wrong.status >= 400, `noto'g'ri kod qabul qilindi: ${wrong.status}`);
  const again = await call(`/auth/v1/factors/${factorId}/challenge`, { method: 'POST', token });
  const verified = await call(`/auth/v1/factors/${factorId}/verify`, {
    method: 'POST',
    token,
    body: { challenge_id: again.json.id, code: totp(enrolled.json.totp.secret) },
  });
  expect(verified.status === 200 && verified.json?.access_token, `kod tasdiqlanmadi: ${verified.status} ${verified.json?.error_code ?? ''}`);
  const claims = JSON.parse(Buffer.from(verified.json.access_token.split('.')[1], 'base64url').toString('utf8'));
  expect(claims.aal === 'aal2', `aal: ${claims.aal}`);
  return 'noto\'g\'ri kod rad etildi; to\'g\'ri kod bilan aal2';
});

await check('REST API javob beradi', async () => {
  const { status: code } = await call('/rest/v1/', { key: secretKey });
  expect(code === 200, `holat kodi ${code}`);
});

await check("Anonim so'rov REST orqali profillarni o'qiy olmaydi", async () => {
  // Jadval hali yaratilmagan bo'lsa (migratsiyalarsiz muhit) ham javob 200 bo'lmasligi kerak.
  const { status: code, json } = await call('/rest/v1/profiles?select=id&limit=1');
  expect(code !== 200, `holat kodi ${code}`);
  return `HTTP ${code}${json?.code ? `, ${json.code}` : ''}`;
});

await check('Storage javob beradi', async () => {
  const { status: code, json } = await call('/storage/v1/bucket', { key: secretKey });
  expect(code === 200 && Array.isArray(json), `holat kodi ${code}`);
  return `${json.length} ta savat`;
});

await check('Pochta tutqich javob beradi', async () => {
  const response = await fetch(`${status.MAILPIT_URL}/api/v1/info`);
  expect(response.status === 200, `holat kodi ${response.status}`);
});

// Tozalash: sinov hisoblari o'chiriladi, shunda tekshiruvni lokal muhitda takrorlash mumkin.
for (const id of createdUsers) {
  await call(`/auth/v1/admin/users/${id}`, { method: 'DELETE', key: secretKey });
}

const failed = results.filter((result) => !result.ok);
const summary = `${results.length - failed.length}/${results.length} tekshiruv o'tdi`;
if (failed.length > 0) {
  console.log(`::error title=supabase-stack-check::${summary}; yiqilgan: ${failed.map((result) => `${result.name} (${result.detail})`).join('; ').replaceAll('%', '')}`);
  process.exit(1);
}
console.log(`::notice title=supabase-stack-check::${summary}`);
