import assert from "node:assert/strict";
import { test } from "node:test";

import { shortDate } from "./presentation";

test("formats fiscal dates as day-month-year without swapping day and month", () => {
  assert.equal(shortDate("23-12-2026"), shortDate("2026-12-23"));
  assert.equal(shortDate("08-12-2026"), shortDate("2026-12-08"));
  assert.notEqual(shortDate("08-12-2026"), shortDate("2026-08-12"));
  assert.equal(shortDate("29-02-2024"), shortDate(new Date("2024-02-29")));
});

test("keeps supported ISO dates and prevents invalid dates from crashing the portal", () => {
  assert.equal(shortDate("2026-12-23T03:00:00Z"), shortDate("2026-12-23"));
  assert.equal(shortDate("31-02-2026"), "—");
  assert.equal(shortDate("2026-02-31"), "—");
  assert.equal(shortDate("invalid"), "—");
  assert.equal(shortDate(new Date(NaN)), "—");
});
