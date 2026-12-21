// Gregorian <-> Hijri date conversion, computed on this machine with the Islamic calendars built into Node's Intl
// (ICU). No outside service is called, so the answer never depends on another provider being up.
//
// These are calculated calendars. The dates announced by a government or a local authority (for example Indonesia's
// Kementerian Agama, which also uses moon sighting) can differ by one day, most often around Ramadan, Syawal and
// Zulhijah.

export const CALENDARS = ["islamic-umalqura", "islamic-civil", "islamic-tbla"];
export const DEFAULT_CALENDAR = "islamic-umalqura";

// The supported range. Umm al-Qura data in ICU covers 1300 to 1600 AH; this keeps well inside it.
export const GREGORIAN_MIN = "1900-01-01";
export const GREGORIAN_MAX = "2100-12-31";
export const HIJRI_MIN_YEAR = 1318;
export const HIJRI_MAX_YEAR = 1524;

const HIJRI_MONTHS = [
  { en: "Muharram", id: "Muharram" },
  { en: "Safar", id: "Safar" },
  { en: "Rabi' al-Awwal", id: "Rabiul Awal" },
  { en: "Rabi' al-Thani", id: "Rabiul Akhir" },
  { en: "Jumada al-Ula", id: "Jumadil Awal" },
  { en: "Jumada al-Akhirah", id: "Jumadil Akhir" },
  { en: "Rajab", id: "Rajab" },
  { en: "Sha'ban", id: "Syakban" },
  { en: "Ramadan", id: "Ramadan" },
  { en: "Shawwal", id: "Syawal" },
  { en: "Dhu al-Qa'dah", id: "Zulkaidah" },
  { en: "Dhu al-Hijjah", id: "Zulhijah" },
];

const GREGORIAN_MONTHS_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const GREGORIAN_MONTHS_EN = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAYS = [
  { en: "Sunday", id: "Minggu" },
  { en: "Monday", id: "Senin" },
  { en: "Tuesday", id: "Selasa" },
  { en: "Wednesday", id: "Rabu" },
  { en: "Thursday", id: "Kamis" },
  { en: "Friday", id: "Jumat" },
  { en: "Saturday", id: "Sabtu" },
];

const DAY_MS = 86_400_000;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// A request the service refuses. The route answers it with 400, so the buyer is not charged.
export class ConversionError extends Error {}

const formatters = new Map();
function hijriPartsOf(ms, calendar) {
  let formatter = formatters.get(calendar);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(`en-u-ca-${calendar}-nu-latn`, {
      year: "numeric",
      month: "numeric",
      day: "numeric",
      timeZone: "UTC",
    });
    formatters.set(calendar, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

function pad(n, width = 2) {
  return String(n).padStart(width, "0");
}

function parseDate(value) {
  if (typeof value !== "string") throw new ConversionError("date is required, as a string YYYY-MM-DD");
  const match = DATE_PATTERN.exec(value);
  if (!match) throw new ConversionError("date must look like YYYY-MM-DD, for example 2026-12-22");
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function describe(ms, calendar) {
  const g = new Date(ms);
  const gYear = g.getUTCFullYear();
  const gMonth = g.getUTCMonth() + 1;
  const gDay = g.getUTCDate();
  const h = hijriPartsOf(ms, calendar);
  const weekday = WEEKDAYS[g.getUTCDay()];
  const monthName = HIJRI_MONTHS[h.month - 1];
  return {
    gregorian: {
      date: `${pad(gYear, 4)}-${pad(gMonth)}-${pad(gDay)}`,
      year: gYear,
      month: gMonth,
      day: gDay,
      formatted: {
        en: `${weekday.en}, ${gDay} ${GREGORIAN_MONTHS_EN[gMonth - 1]} ${gYear}`,
        id: `${weekday.id}, ${gDay} ${GREGORIAN_MONTHS_ID[gMonth - 1]} ${gYear}`,
      },
    },
    hijri: {
      date: `${pad(h.year, 4)}-${pad(h.month)}-${pad(h.day)}`,
      year: h.year,
      month: h.month,
      day: h.day,
      monthName,
      formatted: { en: `${h.day} ${monthName.en} ${h.year} AH`, id: `${h.day} ${monthName.id} ${h.year} H` },
    },
    weekday,
    calendar,
  };
}

function checkCalendar(calendar) {
  if (calendar === undefined) return DEFAULT_CALENDAR;
  if (!CALENDARS.includes(calendar)) throw new ConversionError(`calendar must be one of: ${CALENDARS.join(", ")}`);
  return calendar;
}

// Gregorian YYYY-MM-DD -> both dates.
export function fromGregorian(value, calendar) {
  const cal = checkCalendar(calendar);
  const { year, month, day } = parseDate(value);
  const ms = Date.UTC(year, month - 1, day);
  const back = new Date(ms);
  if (back.getUTCFullYear() !== year || back.getUTCMonth() + 1 !== month || back.getUTCDate() !== day) {
    throw new ConversionError(`${value} is not a real Gregorian date`);
  }
  if (value < GREGORIAN_MIN || value > GREGORIAN_MAX) {
    throw new ConversionError(`Gregorian dates from ${GREGORIAN_MIN} to ${GREGORIAN_MAX} are supported`);
  }
  return describe(ms, cal);
}

// Hijri YYYY-MM-DD -> both dates.
export function fromHijri(value, calendar) {
  const cal = checkCalendar(calendar);
  const { year, month, day } = parseDate(value);
  if (year < HIJRI_MIN_YEAR || year > HIJRI_MAX_YEAR) {
    throw new ConversionError(`Hijri years from ${HIJRI_MIN_YEAR} to ${HIJRI_MAX_YEAR} are supported`);
  }
  if (month < 1 || month > 12) throw new ConversionError("a Hijri month is 1 to 12");
  if (day < 1 || day > 30) throw new ConversionError("a Hijri day is 1 to 30");

  // A first guess from the arithmetic (tabular) calendar, then a look at the days around it in the chosen calendar,
  // which can differ from the guess by a day or two.
  const julianDay =
    day + Math.ceil(29.5 * (month - 1)) + (year - 1) * 354 + Math.floor((3 + 11 * year) / 30) + 1948439.5 - 1;
  const guess = Math.round(julianDay - 2440587.5) * DAY_MS; // Julian day -> milliseconds since 1970-01-01 UTC
  for (const offset of [0, 1, -1, 2, -2, 3, -3]) {
    const ms = guess + offset * DAY_MS;
    const h = hijriPartsOf(ms, cal);
    if (h.year === year && h.month === month && h.day === day) return describe(ms, cal);
  }
  throw new ConversionError(`${value} does not exist in ${cal}: that month has 29 days`);
}

export function convert({ date, to, calendar }) {
  if (to === "hijri") return fromGregorian(date, calendar);
  if (to === "gregorian") return fromHijri(date, calendar);
  throw new ConversionError('to is required: "hijri" (date is Gregorian) or "gregorian" (date is Hijri)');
}
