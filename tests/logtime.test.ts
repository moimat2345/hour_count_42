import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateLogtime, type Location, sliceFrom } from "../src/lib/logtime";

const at = (begin_at: string, end_at: string | null): Location => ({ begin_at, end_at });
const calculate = (locations: Location[], now = "2026-11-30T12:00:00Z", timeZone = "UTC") =>
  calculateLogtime(locations, { now: new Date(now), timeZone });

test("includes empty months from September and does not include future months", () => {
  assert.deepEqual(calculate([]).months.map(m => [m.month, m.minutes]), [
    ["2026-09", 0], ["2026-10", 0], ["2026-11", 0],
  ]);
  assert.equal(calculate([], "2026-08-31T20:00:00Z").months.length, 0);
});

test("clips a session starting before September and splits a session across months", () => {
  const result = calculate([
    at("2026-08-31T23:30:00Z", "2026-09-01T00:15:00Z"),
    at("2026-09-30T23:45:00Z", "2026-10-01T01:00:00Z"),
  ]);
  assert.deepEqual(result.months.map(m => m.minutes), [30, 60, 0]);
});

test("sums seconds before converting the monthly total to complete minutes", () => {
  const result = calculate([
    at("2026-09-01T12:00:00.000Z", "2026-09-01T12:00:40.500Z"),
    at("2026-09-02T12:00:00.000Z", "2026-09-02T12:00:40.500Z"),
  ]);
  assert.equal(result.months[0].minutes, 1);
  assert.equal(result.months[0].milliseconds, 81000);
});

test("overlapping and duplicate sessions never double-count time", () => {
  const result = calculate([
    at("2026-09-01T12:00:00Z", "2026-09-01T14:00:00Z"),
    at("2026-09-01T13:00:00Z", "2026-09-01T15:00:00Z"),
    at("2026-09-01T12:00:00Z", "2026-09-01T14:00:00Z"),
  ]);
  assert.equal(result.months[0].minutes, 180);
});

test("open sessions stop at the snapshot, and future time is never counted", () => {
  const result = calculate([
    at("2026-11-30T10:00:00Z", null),
    at("2026-12-01T10:00:00Z", null),
  ]);
  assert.equal(result.months[2].minutes, 120);
  assert.equal(result.hasActiveSession, true);
  assert.equal(calculate([at("2026-11-30T11:00:00Z", "2026-12-01T11:00:00Z")]).months[2].minutes, 60);
});

test("uses local month boundaries in Bangkok rather than UTC", () => {
  const result = calculate([
    at("2026-09-30T16:30:00Z", "2026-09-30T17:30:00Z"),
  ], "2026-11-30T12:00:00Z", "Asia/Bangkok");
  assert.deepEqual(result.months.map(m => m.minutes), [30, 30, 0]);
});

test("accounts for daylight saving time in Paris", () => {
  const result = calculate([
    at("2026-09-30T22:00:00Z", "2026-10-31T23:00:00Z"),
  ], "2026-11-30T12:00:00Z", "Europe/Paris");
  assert.deepEqual(result.months.map(m => m.minutes), [0, 44700, 0]);
});

test("keeps September 2026 as the start when the year changes", () => {
  assert.deepEqual(calculate([], "2027-01-10T12:00:00Z").months.map(m => m.month),
    ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]);
});

test("fails explicitly on invalid timestamps or timezone rather than displaying a wrong total", () => {
  assert.throws(() => calculate([at("bad-date", null)]));
  assert.throws(() => calculate([at("2026-09-02T12:00:00Z", "2026-09-01T12:00:00Z")]));
  assert.throws(() => calculate([], undefined, "not-a-timezone"));
});

test("counts from a chosen earlier month, clipping the first session in the selected time zone", () => {
  const result = calculateLogtime([
    at("2026-06-30T16:30:00Z", "2026-06-30T17:15:00Z"),
    at("2026-07-31T16:45:00Z", "2026-07-31T17:30:00Z"),
    at("2026-08-01T12:00:00Z", "2026-08-01T13:00:00Z"),
  ], { startMonth: "2026-07", now: new Date("2026-08-15T12:00:00Z"), timeZone: "Asia/Bangkok" });
  assert.deepEqual(result.months.map(m => [m.month, m.minutes]), [["2026-07", 30], ["2026-08", 90]]);
  assert.equal(result.startMonth, "2026-07");
  assert.equal(result.totalMinutes, 120);
  assert.equal(result.totalMilliseconds, 7_200_000);
});

test("rounds the whole-period total only after combining fractional minutes across months", () => {
  const result = calculateLogtime([
    at("2026-10-31T23:59:20Z", "2026-11-01T00:00:40Z"),
    at("2026-09-01T10:00:00Z", "2026-09-01T11:00:00Z"),
  ], { startMonth: "2026-10", now: new Date("2026-11-01T00:01:00Z"), timeZone: "UTC" });
  assert.deepEqual(result.months.map(m => m.minutes), [0, 0]);
  assert.equal(result.totalMilliseconds, 80_000);
  assert.equal(result.totalMinutes, 1);
});

test("a chosen current month includes the live session only up to the snapshot", () => {
  const result = calculateLogtime([
    at("2026-10-31T23:30:00Z", null),
    at("2026-11-01T00:00:00Z", null),
  ], { startMonth: "2026-11", now: new Date("2026-11-01T01:00:00Z"), timeZone: "UTC" });
  assert.deepEqual(result.months.map(m => m.minutes), [60]);
  assert.equal(result.totalMinutes, 60);
});

test("resolves each calendar month independently when the starting month skips midnight", () => {
  const result = calculateLogtime([
    at("2017-11-01T03:00:00Z", "2017-11-01T04:00:00Z"),
  ], { startMonth: "2017-10", now: new Date("2017-11-01T05:00:00Z"), timeZone: "America/Asuncion" });
  assert.deepEqual(result.months.map(m => [m.month, m.minutes]), [["2017-10", 0], ["2017-11", 60]]);
  assert.equal(result.totalMinutes, 60);
});

test("slicing a longer period equals calculating from the later month", () => {
  const locations = [
    at("2026-10-03T08:00:00.400Z", "2026-10-03T17:30:00Z"),
    at("2026-11-30T20:00:00Z", "2026-12-01T03:15:20.700Z"),
    at("2026-12-02T09:00:00Z", "2026-12-02T09:00:40Z"),
    at("2026-12-02T09:00:10Z", "2026-12-02T09:01:30Z"),
    at("2026-12-14T23:00:00Z", null),
  ];
  const options = { timeZone: "Asia/Bangkok", now: new Date("2026-12-15T03:00:00Z") };
  const longer = calculateLogtime(locations, { ...options, startMonth: "2026-10" });
  assert.deepEqual(sliceFrom(longer, "2026-12"), calculateLogtime(locations, { ...options, startMonth: "2026-12" }));
  assert.deepEqual(sliceFrom(longer, "2026-10"), longer);
});

test("time logged today counts only since local midnight, including a session still open", () => {
  const result = calculateLogtime([
    at("2026-12-14T15:00:00Z", "2026-12-14T18:30:00Z"), // 22:00 to 01:30 in Bangkok: 1 h 30 min falls on the 15th
    at("2026-12-15T02:00:00Z", "2026-12-15T03:00:00Z"), // 09:00 to 10:00
    at("2026-12-15T04:00:00Z", null),                   // 11:00, still open at 12:15
  ], { startMonth: "2026-12", now: new Date("2026-12-15T05:15:00Z"), timeZone: "Asia/Bangkok" });
  assert.equal(result.todayMilliseconds, (90 + 60 + 75) * 60_000);
});
