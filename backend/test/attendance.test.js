import assert from "node:assert/strict";
import test from "node:test";
import { getBusinessDateTime, isLateArrival, isValidDate } from "../src/utils/attendance.js";

test("uses the configured business timezone for attendance date and time", function () {
  const result = getBusinessDateTime(new Date("2026-12-07T08:01:00.000Z"), "Africa/Douala");
  assert.deepEqual(result, { date: "2026-12-07", time: "09:01" });
});

test("marks arrivals after 08:00 as late, but not arrivals at 08:00", function () {
  assert.equal(isLateArrival("08:00"), false);
  assert.equal(isLateArrival("08:01"), true);
});

test("rejects impossible attendance dates", function () {
  assert.equal(isValidDate("2026-12-07"), true);
  assert.equal(isValidDate("2026-02-30"), false);
});
