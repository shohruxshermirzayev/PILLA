// k6 yuklama ssenariysi (NFR-01/02): kirgan talabalar va rahbarlar ilovaning asosiy sahifalarini ochadi.
// Ishga tushirish: docs/LOAD-TEST.md. Muhit: BASE (ilova manzili), SESSIONS (sessions.json yo'li), PROFILE (smoke|ramp|soak).
import http from "k6/http";
import { check, group, sleep } from "k6";
import { SharedArray } from "k6/data";
import { Trend } from "k6/metrics";

// Bir nechta ilova nusxasi (vergul bilan): har virtual foydalanuvchi bittasiga bog'lanadi (yuk taqsimlovchisi o'rnida).
const BASES = (__ENV.BASE || "http://host.docker.internal:3300").split(",");
const sessions = new SharedArray("sessions", () => JSON.parse(open(__ENV.SESSIONS || "/data/sessions.json")));
const students = sessions.filter((s) => s.role === "student");
const experts = sessions.filter((s) => s.role === "expert");

const pageTime = new Trend("page_duration", true);

const PROFILES = {
  smoke: { stages: [{ duration: "30s", target: 5 }] },
  // Bosqichma-bosqich: 50 → 150 → 300 bir vaqtdagi foydalanuvchi (har biri 1–3 s o'ylab keyingi sahifaga o'tadi).
  ramp: {
    stages: [
      { duration: "1m", target: 50 },
      { duration: "2m", target: 50 },
      { duration: "1m", target: 150 },
      { duration: "2m", target: 150 },
      { duration: "1m", target: 300 },
      { duration: "2m", target: 300 },
      { duration: "30s", target: 0 },
    ],
  },
};
// Doimiy yuk: VUS ta talaba DURATION davomida (bosqichlarni alohida, toza o'lchash uchun).
PROFILES.steady = { stages: [{ duration: "20s", target: Number(__ENV.VUS || 50) }, { duration: __ENV.DURATION || "2m", target: Number(__ENV.VUS || 50) }] };
const profile = PROFILES[__ENV.PROFILE || "smoke"];
const PAGES = ["app", "practice", "practice_workspace", "linguistics", "observation", "projects", "integration", "practice_review", "practice_stats"];

export const options = {
  scenarios: {
    students: { executor: "ramping-vus", startVUs: 0, stages: profile.stages, exec: "student", gracefulRampDown: "10s" },
    experts: {
      executor: "ramping-vus",
      startVUs: 0,
      // Rahbarlar talabalarning ~7 % i (20 / 300).
      stages: profile.stages.map((s) => ({ duration: s.duration, target: Math.max(s.target > 0 ? 1 : 0, Math.round(s.target / 15)) })),
      exec: "expert",
      gracefulRampDown: "10s",
    },
  },
  thresholds: {
    // NFR-02: 95 % javob 500 ms dan tez.
    http_req_duration: ["p(95)<500"],
    http_req_failed: ["rate<0.01"],
    // Har sahifa alohida (natijada sahifalar bo'yicha qatorlar chiqadi).
    ...Object.fromEntries(PAGES.map((name) => [`page_duration{name:${name}}`, ["p(95)<500"]])),
  },
  summaryTrendStats: ["avg", "med", "p(90)", "p(95)", "p(99)", "max"],
};

function visit(session, path, name) {
  const base = BASES[(__VU - 1) % BASES.length];
  const response = http.get(`${base}${path}`, { headers: { Cookie: session.cookie }, redirects: 0, tags: { name } });
  pageTime.add(response.timings.duration, { name });
  check(response, {
    [`${name}: 200`]: (r) => r.status === 200,
    // Kirish sahifasiga yo'naltirilmagan (seans ishlayapti).
    [`${name}: seans`]: (r) => !String(r.headers.Location || "").includes("/login"),
  });
  sleep(1 + Math.random() * 2);
  return response;
}

export function student() {
  const session = students[(__VU - 1) % students.length];
  group("talaba", () => {
    visit(session, "/uz/app", "app");
    visit(session, "/uz/practice", "practice");
    visit(session, `/uz/practice/${session.enrollment}`, "practice_workspace");
    visit(session, "/uz/linguistics", "linguistics");
    visit(session, "/uz/observation", "observation");
    visit(session, "/uz/projects", "projects");
    visit(session, "/uz/integration", "integration");
  });
}

export function expert() {
  const session = experts[(__VU - 1) % experts.length];
  group("rahbar", () => {
    visit(session, "/uz/app", "app");
    visit(session, "/uz/practice/review", "practice_review");
    visit(session, "/uz/practice/stats", "practice_stats");
  });
}
