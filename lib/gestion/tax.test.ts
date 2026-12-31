import test from "node:test";
import assert from "node:assert/strict";
import { range, calculate, csv, validEntries, type Sale } from "./tax";
const sale: Sale = {
  id: "1",
  date: "01-02-2024",
  encf: "E310000000001",
  buyer: "Cliente",
  kind: 31,
  taxable: "100.10",
  exempt: "50.00",
  tax: "18.02",
  review: false,
  conditional: false,
  reference: null,
};
const credit = {
  ...sale,
  kind: 34,
  taxable: "20.00",
  exempt: "0",
  tax: "3.60",
};
test("year boundary, non-calendar fiscal year, leap February", () => {
  assert.deepEqual(range("2024-02", "IT-1"), ["2024-02-01", "2024-03-01"]);
  assert.deepEqual(range("2025-03", "IR-2"), ["2024-04-01", "2025-04-01"]);
  assert.deepEqual(range("2025-12", "IR-2"), ["2025-01-01", "2026-01-01"]);
  assert.throws(() => range("2025-13", "IR-2"));
});
test("IT-1 credits, carryforward and late E34", () => {
  assert.deepEqual(
    calculate("IT-1", [sale, credit], { previous: "15" }).at(-1),
    ["Posible saldo a favor", "0.58"],
  );
  assert.equal(
    calculate("IT-1", [sale, { ...credit, review: true }], {}).at(-1)?.[1],
    "18.02",
  );
});
test("IR-2 excludes ITBIS, subtracts cost and allows advances", () => {
  assert.equal(
    calculate("IR-2", [sale, credit], {
      cost: "30",
      rate: "27",
      prepaid: "5",
    }).at(-1)?.[1],
    "22.03",
  );
  assert.equal(
    calculate("IR-2", [sale], { expenses: "500", rate: "27" }).at(-1)?.[1],
    "0.00",
  );
  assert.equal(validEntries("IR-2", { rate: "120" }), false);
});
test("CSV escapes spreadsheet formulas and quotes", () => {
  assert.equal(
    csv([["=1+1", 'a"b', "-12.00"]]),
    '\uFEFF"\'=1+1","a""b","-12.00"',
  );
});
