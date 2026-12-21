// The conversion itself, without the server or a payment.
import test from "node:test";
import assert from "node:assert/strict";
import { CALENDARS, ConversionError, convert, fromGregorian, fromHijri } from "../src/hijri.mjs";

test("known dates in the Umm al-Qura calendar", () => {
  assert.equal(fromGregorian("2026-12-22").hijri.date, "1448-07-13");
  assert.equal(fromHijri("1447-09-01").gregorian.date, "2026-02-18"); // 1 Ramadan 1447
  assert.equal(fromHijri("1448-01-01").gregorian.formatted.en.endsWith("2026"), true); // 1 Muharram 1448
});

test("names in English and Indonesian", () => {
  const answer = fromGregorian("2026-12-22");
  assert.deepEqual(answer.weekday, { en: "Tuesday", id: "Selasa" });
  assert.deepEqual(answer.hijri.monthName, { en: "Rajab", id: "Rajab" });
  assert.equal(answer.hijri.formatted.en, "13 Rajab 1448 AH");
});

test("every day from 2000 to 2050 converts back to itself, in every calendar", () => {
  for (const calendar of CALENDARS) {
    for (let ms = Date.UTC(2000, 0, 1); ms <= Date.UTC(2050, 11, 31); ms += 86_400_000) {
      const gregorian = new Date(ms).toISOString().slice(0, 10);
      const hijri = convert({ date: gregorian, to: "hijri", calendar }).hijri.date;
      assert.equal(convert({ date: hijri, to: "gregorian", calendar }).gregorian.date, gregorian, `${calendar} ${gregorian}`);
    }
  }
});

test("a day 30 in a 29-day month is refused", () => {
  // In the tabular civil calendar, odd months have 30 days and even months 29.
  assert.throws(() => fromHijri("1448-02-30", "islamic-civil"), ConversionError);
});

test("bad input is refused with a ConversionError", () => {
  for (const request of [
    {},
    { date: "2026-12-22" },
    { date: 20261222, to: "hijri" },
    { date: "2026-12-22", to: "hijri", calendar: "gregorian" },
    { date: "2101-01-01", to: "hijri" },
    { date: "1448-00-10", to: "gregorian" },
    { date: "1448-01-31", to: "gregorian" },
  ]) {
    assert.throws(() => convert(request), ConversionError, JSON.stringify(request));
  }
});
