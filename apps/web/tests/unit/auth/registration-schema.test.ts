import { describe, expect, it } from "vitest";
import { parseRegistration, RESUBMISSION_FIELDS, todayInTashkent } from "@/lib/auth/registration-schema";

const TODAY = "2026-11-30";

/** Forma to'g'ri to'ldirilgandagi qiymatlar: hammasi satr, formadan kelgandek. */
const valid = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  username: "aziza_k",
  password: "Kitob-daftar-7",
  passwordConfirm: "Kitob-daftar-7",
  phone: "90 123 45 67",
  firstName: "Aziza",
  lastName: "Karimova",
  patronymic: "Anvar qizi",
  institutionId: "",
  institutionOther: "Farg'ona davlat universiteti",
  facultyName: "Pedagogika fakulteti",
  specializationName: "Boshlang'ich ta'lim",
  courseYear: "2",
  groupName: "BT-21",
  studyForm: "full_time",
  birthDate: "",
  birthPlace: "",
  email: "",
  locale: "uz",
  termsAccepted: "on",
  ...overrides,
});

const fieldsOf = (raw: Record<string, unknown>) => {
  const result = parseRegistration(raw, TODAY);
  return result.ok ? {} : result.fields;
};

describe("ro'yxatdan o'tish formasi sxemasi", () => {
  it("to'g'ri to'ldirilgan forma qabul qilinadi va qiymatlar me'yorlashtiriladi", () => {
    const result = parseRegistration(
      valid({
        username: "  Aziza_K ",
        phone: "+998 (90) 123-45-67",
        firstName: "  Aziza ",
        institutionId: "0191d2f0-7b5e-7c1a-9f3e-0123456789ab",
        institutionOther: "",
        birthDate: "2004-05-17",
        birthPlace: " Namangan shahri ",
        email: "  Aziza.Karimova@Example.UZ ",
        locale: "uz-Cyrl",
      }),
      TODAY,
    );
    expect(result).toEqual({
      ok: true,
      value: {
        username: "aziza_k",
        password: "Kitob-daftar-7",
        phone: "+998901234567",
        firstName: "Aziza",
        lastName: "Karimova",
        patronymic: "Anvar qizi",
        institutionId: "0191d2f0-7b5e-7c1a-9f3e-0123456789ab",
        institutionOther: null,
        facultyName: "Pedagogika fakulteti",
        specializationName: "Boshlang'ich ta'lim",
        courseYear: 2,
        groupName: "BT-21",
        studyForm: "full_time",
        birthDate: "2004-05-17",
        birthPlace: "Namangan shahri",
        email: "aziza.karimova@example.uz",
        locale: "uz-Cyrl",
        termsAccepted: true,
      },
    });
  });

  it("ixtiyoriy maydonlar bo'sh qoldirilishi mumkin (BR-02)", () => {
    const result = parseRegistration(valid(), TODAY);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toMatchObject({ birthDate: null, birthPlace: null, email: null, institutionId: null });
      expect(result.value.institutionOther).toBe("Farg'ona davlat universiteti");
    }
  });

  it("natijada parol tasdig'i yo'q: u faqat solishtirish uchun", () => {
    const result = parseRegistration(valid(), TODAY);
    expect(result.ok && Object.keys(result.value)).not.toContain("passwordConfirm");
  });

  it("bo'sh forma: har bir majburiy maydon uchun xato (BR-01)", () => {
    expect(fieldsOf({})).toEqual({
      username: "required",
      password: "required",
      passwordConfirm: "required",
      phone: "required",
      firstName: "required",
      lastName: "required",
      patronymic: "required",
      institutionId: "required",
      facultyName: "required",
      specializationName: "required",
      courseYear: "required",
      groupName: "required",
      studyForm: "required",
      locale: "invalid",
      termsAccepted: "required",
    });
  });

  it("bir nechta maydonga bog'liq xatolar boshqa maydon xatolari bilan birga ko'rsatiladi", () => {
    // Foydalanuvchi bitta xatoni tuzatib, keyin yangisini ko'rmasligi kerak.
    expect(
      fieldsOf(valid({ firstName: "", password: "1234567890", passwordConfirm: "1234567890", institutionOther: "", birthDate: "2030-01-01" })),
    ).toEqual({ firstName: "required", password: "too_common", institutionId: "required", birthDate: "in_future" });
    expect(fieldsOf(valid({ phone: "xato", passwordConfirm: "boshqa-parol-99" }))).toEqual({
      phone: "invalid",
      passwordConfirm: "mismatch",
    });
  });

  it("faqat bo'shliqdan iborat qiymat to'ldirilmagan hisoblanadi", () => {
    expect(fieldsOf(valid({ username: "   ", firstName: "  ", phone: " ", courseYear: " ", institutionOther: "  " }))).toEqual({
      username: "required",
      firstName: "required",
      phone: "required",
      courseYear: "required",
      institutionId: "required",
    });
  });

  it.each([
    ["ab", "too_short"],
    ["a".repeat(31), "too_long"],
    ["9aziza", "invalid_start"],
    ["aziza karimova", "invalid_chars"],
    ["азиза", "invalid_start"],
    ["admin", "reserved"],
  ])("username %j → %s (umumiy paketdagi qoidalar)", (username, code) => {
    expect(fieldsOf(valid({ username }))).toEqual({ username: code });
  });

  it.each([
    ["Qisqa-12", "too_short"],
    ["a1".repeat(40), "too_long"],
    ["1234567890", "too_common"],
    ["aziza_k2004", "same_as_username"],
  ])("parol %j → %s", (password, code) => {
    expect(fieldsOf(valid({ password, passwordConfirm: password }))).toEqual({ password: code });
  });

  it("parol va tasdig'i mos kelmasa xato tasdiq maydonida", () => {
    expect(fieldsOf(valid({ passwordConfirm: "Kitob-daftar-8" }))).toEqual({ passwordConfirm: "mismatch" });
  });

  it("parol qirqilmaydi: chetdagi bo'shliq ham parolning bir qismi", () => {
    const result = parseRegistration(valid({ password: " Kitob-daftar-7 ", passwordConfirm: " Kitob-daftar-7 " }), TODAY);
    expect(result.ok && result.value.password).toBe(" Kitob-daftar-7 ");
    expect(fieldsOf(valid({ password: "Kitob-daftar-7 " }))).toEqual({ passwordConfirm: "mismatch" });
  });

  it.each(["12345", "+7 901 234 56 67", "90 123 45 6", "telefon", "+998 00 123 45 67"])(
    "telefon %j qabul qilinmaydi",
    (phone) => {
      expect(fieldsOf(valid({ phone }))).toEqual({ phone: "invalid" });
    },
  );

  it.each([
    ["firstName", "a".repeat(81), "too_long"],
    ["lastName", "b".repeat(81), "too_long"],
    ["patronymic", "c".repeat(81), "too_long"],
    ["facultyName", "f", "too_short"],
    ["specializationName", "y".repeat(201), "too_long"],
    ["groupName", "g".repeat(41), "too_long"],
    ["birthPlace", "q", "too_short"],
    ["institutionOther", "x", "too_short"],
  ])("%s = %j → %s", (field, value, code) => {
    expect(fieldsOf(valid({ [field]: value }))).toEqual({ [field]: code });
  });

  it.each(["0", "7", "2.5", "ikkinchi", "-1"])("kurs %j qabul qilinmaydi (1–6)", (courseYear) => {
    expect(fieldsOf(valid({ courseYear }))).toEqual({ courseYear: "invalid" });
  });

  it("muassasa tanlanmagan va yozilmagan bo'lsa xato", () => {
    expect(fieldsOf(valid({ institutionOther: "" }))).toEqual({ institutionId: "required" });
  });

  it("muassasa kaliti UUID bo'lishi shart", () => {
    expect(fieldsOf(valid({ institutionId: "other", institutionOther: "" }))).toEqual({ institutionId: "invalid" });
  });

  it("ma'lumotnomadan muassasa tanlangan bo'lsa, qo'lda yozilgan nom hisobga olinmaydi", () => {
    const result = parseRegistration(
      valid({ institutionId: "0191d2f0-7b5e-7c1a-9f3e-0123456789ab", institutionOther: "Boshqa universitet" }),
      TODAY,
    );
    expect(result.ok && result.value).toMatchObject({
      institutionId: "0191d2f0-7b5e-7c1a-9f3e-0123456789ab",
      institutionOther: null,
    });
  });

  it.each([
    ["2026-13-40", "invalid"],
    ["17.05.2004", "invalid"],
    ["2026-12-01", "in_future"],
    ["1929-12-31", "too_early"],
  ])("tug'ilgan sana %j → %s", (birthDate, code) => {
    expect(fieldsOf(valid({ birthDate }))).toEqual({ birthDate: code });
  });

  it("bugungi sana va 1930-yil 1-yanvar qabul qilinadi (chegaralar)", () => {
    expect(fieldsOf(valid({ birthDate: TODAY }))).toEqual({});
    expect(fieldsOf(valid({ birthDate: "1930-01-01" }))).toEqual({});
  });

  it.each(["manzil-emas", "ikki@belgi@example.uz", "bo'sh joy@example.uz", "@example.uz", "aziza@"])(
    "email %j qabul qilinmaydi",
    (email) => {
      expect(fieldsOf(valid({ email }))).toEqual({ email: "invalid" });
    },
  );

  it("texnik manzillar domenidagi email qabul qilinmaydi (D-45)", () => {
    expect(fieldsOf(valid({ email: "kimdir@users.pilla.invalid" }))).toEqual({ email: "invalid" });
  });

  it("254 belgidan uzun email qabul qilinmaydi", () => {
    expect(fieldsOf(valid({ email: `${"a".repeat(250)}@example.uz` }))).toEqual({ email: "too_long" });
  });

  it.each(["de", "", "UZ", "uz-cyrl"])("noma'lum til %j qabul qilinmaydi", (locale) => {
    expect(fieldsOf(valid({ locale }))).toEqual({ locale: "invalid" });
  });

  it("satr bo'lmagan qiymatlar (soxta so'rov) xato beradi, dastur yiqilmaydi", () => {
    const fields = fieldsOf({
      username: 5,
      password: ["a"],
      passwordConfirm: null,
      phone: { a: 1 },
      firstName: 1,
      lastName: true,
      patronymic: [],
      institutionId: 7,
      institutionOther: 7,
      facultyName: {},
      specializationName: 0,
      courseYear: "x",
      groupName: null,
      studyForm: 3,
      birthDate: 20040517,
      birthPlace: 5,
      email: 5,
      locale: 5,
      termsAccepted: true,
    });
    expect(Object.keys(fields).sort()).toEqual(
      [
        "birthDate",
        "birthPlace",
        "courseYear",
        "email",
        "facultyName",
        "firstName",
        "groupName",
        "institutionId",
        "institutionOther",
        "lastName",
        "locale",
        "password",
        "passwordConfirm",
        "patronymic",
        "phone",
        "specializationName",
        "studyForm",
        "termsAccepted",
        "username",
      ].sort(),
    );
  });

  it("ro'yxatda yo'q maydonlar natijaga kirmaydi (masalan, holat yoki rol)", () => {
    const result = parseRegistration(valid({ status: "active", role: "admin", is_test_account: true }), TODAY);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(Object.keys(result.value).sort()).toEqual(
        [
          "birthDate",
          "birthPlace",
          "courseYear",
          "email",
          "facultyName",
          "firstName",
          "groupName",
          "institutionId",
          "institutionOther",
          "lastName",
          "locale",
          "password",
          "patronymic",
          "phone",
          "specializationName",
          "studyForm",
          "termsAccepted",
          "username",
        ].sort(),
      );
    }
  });

  it.each([undefined, "", "off", "true", true, "on "])("shartlarga rozilik belgilanmasa (%j) xato: majburiy", (termsAccepted) => {
    expect(fieldsOf(valid({ termsAccepted }))).toEqual({ termsAccepted: "required" });
  });

  it("qayta yuborishda rozilik so'ralmaydi: u ro'yxatdan o'tishda berilgan", () => {
    expect(RESUBMISSION_FIELDS).not.toContain("termsAccepted");
  });

  it.each(["full_time", "part_time", "evening"] as const)("ta'lim shakli %j qabul qilinadi", (studyForm) => {
    const result = parseRegistration(valid({ studyForm }), TODAY);
    expect(result.ok && result.value.studyForm).toBe(studyForm);
  });

  it.each([undefined, "", "   "])("ta'lim shakli tanlanmasa (%j) xato: majburiy", (studyForm) => {
    expect(fieldsOf(valid({ studyForm }))).toEqual({ studyForm: "required" });
  });

  it.each(["kunduzgi", "Full_time", "distance", " full_time ", 1, ["evening"]])("noma'lum ta'lim shakli %j qabul qilinmaydi", (studyForm) => {
    expect(fieldsOf(valid({ studyForm }))).toEqual({ studyForm: "invalid" });
  });

  it("bugungi sana Toshkent vaqti bo'yicha olinadi", () => {
    // 2026-11-30 21:30 UTC — Toshkentda (UTC+5) allaqachon 1-dekabr.
    expect(todayInTashkent(new Date("2026-11-30T21:30:00Z"))).toBe("2026-12-01");
    expect(todayInTashkent(new Date("2026-11-30T18:59:59Z"))).toBe("2026-11-30");
  });
});

describe("arizani qayta yuborish sxemasi", () => {
  const resubmission = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
    phone: "+998 91 765 43 21",
    firstName: "Aziza",
    lastName: "Karimova",
    patronymic: "Anvar qizi",
    institutionId: "",
    institutionOther: "Farg'ona davlat universiteti",
    facultyName: "Pedagogika fakulteti",
    specializationName: "Boshlang'ich ta'lim",
    courseYear: "3",
    groupName: " BT-21-uzb ",
    studyForm: "part_time",
    birthDate: "",
    birthPlace: "",
    ...overrides,
  });

  it("username, parol, email va til talab qilinmaydi; qolganlari me'yorlashtiriladi", async () => {
    const { parseResubmission } = await import("@/lib/auth/registration-schema");
    expect(parseResubmission(resubmission(), TODAY)).toEqual({
      ok: true,
      value: {
        phone: "+998917654321",
        firstName: "Aziza",
        lastName: "Karimova",
        patronymic: "Anvar qizi",
        institutionId: null,
        institutionOther: "Farg'ona davlat universiteti",
        facultyName: "Pedagogika fakulteti",
        specializationName: "Boshlang'ich ta'lim",
        courseYear: 3,
        groupName: "BT-21-uzb",
        studyForm: "part_time",
        birthDate: null,
        birthPlace: null,
      },
    });
  });

  it("ro'yxatdan o'tishdagi qoidalar amal qiladi", async () => {
    const { parseResubmission } = await import("@/lib/auth/registration-schema");
    const result = parseResubmission(
      resubmission({ phone: "123", courseYear: "8", institutionOther: "", birthDate: "2030-01-01", firstName: "", studyForm: "sirtqi" }),
      TODAY,
    );
    expect(result).toEqual({
      ok: false,
      fields: {
        phone: "invalid",
        courseYear: "invalid",
        institutionId: "required",
        birthDate: "in_future",
        firstName: "required",
        studyForm: "invalid",
      },
    });
    expect(parseResubmission(resubmission({ studyForm: "" }), TODAY)).toEqual({ ok: false, fields: { studyForm: "required" } });
  });

  it("username yoki holat kabi ortiqcha maydonlar natijaga kirmaydi", async () => {
    const { parseResubmission } = await import("@/lib/auth/registration-schema");
    const result = parseResubmission(resubmission({ username: "boshqa", status: "active", email: "x@example.uz" }), TODAY);
    expect(result.ok && Object.keys(result.value)).not.toContain("username");
    expect(result.ok && Object.keys(result.value)).not.toContain("status");
    expect(result.ok && Object.keys(result.value)).not.toContain("email");
  });
});
