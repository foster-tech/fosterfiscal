import test from "node:test";
import assert from "node:assert/strict";
import { normalize, exportData, totals } from "./formats";
const month = "2026-02",
  rnc = "000000000";
const base = {
  identity: "1",
  party: "000000001",
  issued: "2026-02-14",
  category: "01",
  ncf: "B0100000001",
  vat: "18",
};
const buy = {
  ...base,
  payment: "01",
  services: "59.85",
  goods: "40.15",
  cost: "4.70",
};
const sale = { ...base, amount: "100", bank: "98", cash: "20" };
test("606 serializa 23 columnas, bienes y servicios, fechas y anticipo", () => {
  const result = exportData("606", month, rnc, [
    buy,
    { ...buy, ncf: "E310000000002" },
  ]);
  const [header, line] = result.txt.split("\r\n");
  assert.equal(header, "606|000000000|202602|2");
  assert.deepEqual(line.split("|"), [
    "000000001",
    "1",
    "01",
    "B0100000001",
    "",
    "20260214",
    "",
    "59.85",
    "40.15",
    "100.00",
    "18.00",
    "",
    "",
    "4.70",
    "13.30",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "01",
  ]);
});
test("607 verifica medios de pago y separa e-CF", () => {
  const result = exportData("607", month, rnc, [sale]);
  const [header, line] = result.txt.split("\r\n");
  assert.equal(header, "607|000000000|202602|1");
  assert.deepEqual(line.split("|"), [
    "000000001",
    "1",
    "B0100000001",
    "",
    "01",
    "20260214",
    "",
    "100.00",
    "18.00",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "20.00",
    "98.00",
    "",
    "",
    "",
    "",
    "",
  ]);
  assert.throws(
    () => normalize("607", month, { ...sale, bank: "13" }),
    /medios/,
  );
  assert.throws(
    () => normalize("607", month, { ...sale, ncf: "E310000000001" }),
    /e-CF/,
  );
});
test("B02 below threshold is only in summary; threshold in both", () => {
  const below = { ...sale, ncf: "B0200000001", party: "" };
  const at = {
    ...sale,
    ncf: "B0200000002",
    amount: "250000",
    vat: "0",
    bank: "249980",
  };
  assert.equal(exportData("607", month, rnc, [below]).txt, "");
  const result = exportData("607", month, rnc, [below, at]);
  assert.equal(result.count, 1);
  assert.equal(result.consumption, 2);
  assert.equal(result.summary[0][1], "250100.00");
  assert.ok(!result.txt.includes(below.ncf));
  assert.throws(() => normalize("607", month, { ...at, party: "" }));
});
test("notas restan en totales y mantienen importes positivos en TXT", () => {
  const note = { ...sale, ncf: "B0400000001" };
  assert.throws(() => normalize("607", month, note));
  const adjusted = normalize("607", month, { ...note, reference: sale.ncf });
  assert.equal(totals([sale, adjusted], "amount"), "0.00");
  assert.ok(
    exportData("607", month, rnc, [adjusted]).txt.includes("|100.00|18.00|"),
  );
});
test("retención posterior exige fecha e importe", () => {
  const old = { ...buy, issued: "2025-12-31" };
  assert.throws(() => normalize("606", month, old));
  assert.throws(() => normalize("606", month, { ...old, held: "1" }));
  const paid = { ...old, held: "1", paid: "2026-02-08" };
  assert.equal(normalize("606", month, paid).held, "1.00");
  assert.throws(() => normalize("606", month, { ...paid, payment: "04" }));
  assert.throws(() => normalize("606", month, { ...paid, paid: "2026-02-29" }));
});
test("rechaza duplicados, caracteres de control, crédito fiscal excesivo y negativos", () => {
  assert.throws(() => exportData("607", month, rnc, [sale, sale]));
  for (const changes of [
    { party: "x|1" },
    { cost: "19" },
    { vat: "-2" },
    { ncf: "B0100000001|" },
  ])
    assert.throws(() => normalize("606", month, { ...buy, ...changes }));
  assert.equal(
    exportData("606", month, rnc, [buy, { ...buy, party: "000000002" }]).count,
    2,
  );
});
