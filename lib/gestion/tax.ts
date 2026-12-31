import Decimal from "decimal.js";

export type Report = "IT-1" | "IR-2";
export type Sale = {
  id: string;
  date: string;
  encf: string;
  buyer: string;
  kind: number;
  taxable: string;
  exempt: string;
  tax: string;
  conditional: boolean;
  review: boolean;
  reference: string | null;
};
export type Entries = Record<string, string>;
export const fields: Record<Report, Record<string, string>> = {
  "IT-1": {
    extra: "Otros débitos de ITBIS",
    purchases: "ITBIS deducible en compras locales",
    imports: "ITBIS deducible en importaciones",
    withheld: "Retenciones computables a favor",
    previous: "Saldo a favor aplicable",
    other: "Otros créditos autorizados",
  },
  "IR-2": {
    income: "Otros ingresos gravables",
    cost: "Costo de ventas",
    expenses: "Gastos del ejercicio",
    added: "Ajustes positivos y no deducibles",
    deducted: "Ajustes negativos y deducciones",
    loss: "Pérdidas anteriores admisibles",
    rate: "Tasa aplicable (%)",
    prepaid: "Anticipos pagados",
    withheld: "Retenciones acreditables",
    other: "Otros créditos aplicables",
  },
};
export function range(period: string, report: Report) {
  if (!/^20\d\d-(0[1-9]|1[012])$/.test(period)) throw Error("Período inválido");
  const [y, m] = period.split("-").map(Number);
  const iso = (offset: number) =>
    new Date(Date.UTC(y, m + offset, 1)).toISOString().slice(0, 10);
  return [iso(report === "IT-1" ? -1 : -12), iso(0)] as const;
}
export function validEntries(report: Report, entries: Entries) {
  return (
    Object.keys(fields[report]).every(
      (k) =>
        typeof entries[k] === "string" &&
        /^\d{1,13}(\.\d{1,2})?$/.test(entries[k]),
    ) &&
    (report !== "IR-2" || Number(entries.rate) <= 100)
  );
}
export function calculate(report: Report, sales: Sale[], entries: Entries) {
  const val = (name: string) => new Decimal(entries[name] || 0);
  const sum = (key: "taxable" | "exempt" | "tax") =>
    sales.reduce((total, sale) => {
      if (key === "tax" && sale.review) return total;
      return total.plus(
        new Decimal(sale[key]).times(sale.kind === 34 ? -1 : 1),
      );
    }, new Decimal(0));
  const taxable = sum("taxable"),
    exempt = sum("exempt"),
    income = taxable.plus(exempt),
    tax = sum("tax");
  const lines: [string, string][] = [];
  const add = (label: string, n: Decimal) => lines.push([label, n.toFixed(2)]);
  add("Operaciones gravadas netas", taxable);
  add("Operaciones exentas netas", exempt);
  add("Ventas netas sin ITBIS", income);
  let balance: Decimal;
  if (report === "IT-1") {
    add("ITBIS neto de comprobantes", tax);
    const credits = val("purchases")
      .plus(val("imports"))
      .plus(val("withheld"))
      .plus(val("previous"))
      .plus(val("other"));
    add("Créditos y deducciones", credits);
    balance = tax.plus(val("extra")).minus(credits);
  } else {
    const result = income
      .plus(val("income"))
      .minus(val("cost"))
      .minus(val("expenses"));
    add("Resultado antes de ajustes", result);
    const base = Decimal.max(
      0,
      result.plus(val("added")).minus(val("deducted")).minus(val("loss")),
    );
    add("Base imponible estimada", base);
    if (!entries.rate) return lines;
    const isr = base
      .times(val("rate"))
      .div(100)
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    add("ISR estimado", isr);
    balance = isr
      .minus(val("prepaid"))
      .minus(val("withheld"))
      .minus(val("other"));
  }
  add(
    balance.isNegative() ? "Posible saldo a favor" : "Saldo estimado a pagar",
    balance.abs(),
  );
  return lines;
}

export function csv(rows: string[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((value) => {
            const safe =
              /^[\s]*[=+@-]/.test(value) && !/^-[0-9]+(\.\d+)?$/.test(value)
                ? "'" + value
                : value;
            return '"' + safe.replace(/"/g, '""') + '"';
          })
          .join(","),
      )
      .join("\r\n")
  );
}
