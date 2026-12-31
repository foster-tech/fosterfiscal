import Decimal from "decimal.js";
import { csv } from "./tax";

export type Format = "606" | "607";
export type Values = Record<string, string>;
export type Voucher = { id: string; revision: number; data: Values };
export const periods = /^20\d\d-(0[1-9]|1[012])$/;
export const purchaseCategories = [
  "Gastos de personal",
  "Trabajos, suministros y servicios",
  "Arrendamientos",
  "Activos fijos",
  "Representación",
  "Otras deducciones admitidas",
  "Gastos financieros",
  "Gastos extraordinarios",
  "Costo de venta",
  "Adquisición de activos",
  "Seguros",
];
export const incomeTypes = [
  "Operaciones",
  "Financieros",
  "Extraordinarios",
  "Arrendamientos",
  "Venta de activo depreciable",
  "Otros ingresos",
];
export const paymentTypes = [
  "Efectivo",
  "Cheque, transferencia o depósito",
  "Tarjeta",
  "Compra a crédito",
  "Permuta",
  "Nota de crédito",
  "Mixto",
];
export const tender: Values = {
  cash: "Efectivo",
  bank: "Cheque, transferencia o depósito",
  card: "Tarjeta",
  credit: "Venta a crédito",
  voucher: "Bonos o certificados",
  swap: "Permuta",
  other: "Otras formas de venta",
};
const headings: Values = {
  party: "RNC, cédula o pasaporte",
  identity: "Tipo de identificación",
  category: "Tipo de bienes y servicios",
  ncf: "NCF",
  reference: "NCF modificado",
  issued: "Fecha del comprobante",
  paid: "Fecha de pago",
  services: "Servicios",
  goods: "Bienes",
  amount: "Monto facturado",
  vat: "ITBIS facturado",
  held: "ITBIS retenido",
  proportional: "ITBIS sujeto a proporcionalidad",
  cost: "ITBIS llevado al costo",
  advance: "ITBIS por adelantar",
  collected: "ITBIS percibido",
  retention: "Tipo de retención ISR",
  isr: "ISR retenido",
  isrCollected: "ISR percibido",
  isc: "Impuesto selectivo al consumo",
  fees: "Otros impuestos y tasas",
  tip: "Propina legal",
  payment: "Forma de pago",
  ...tender,
};
export const columns = {
  "606":
    "party identity category ncf reference issued paid services goods amount vat held proportional cost advance collected retention isr isrCollected isc fees tip payment".split(
      " ",
    ),
  "607":
    "party identity ncf reference category issued paid amount vat held collected isr isrCollected isc fees tip cash bank card credit voucher swap other".split(
      " ",
    ),
};
const metadata = [
  "party",
  "identity",
  "ncf",
  "reference",
  "issued",
  "paid",
  "category",
  "retention",
  "payment",
];
export function label(k: string, report: Format) {
  if (report === "607") {
    if (k === "paid") return "Fecha de retención";
    if (k === "category") return "Tipo de ingreso";
    if (k === "held") return "ITBIS retenido por terceros";
    if (k === "isr") return "ISR retenido por terceros";
  }
  return headings[k];
}
export function signed(data: Values) {
  return /^(B04|E34)/.test(data.ncf) ? -1 : 1;
}
const n = (v: string) => new Decimal(v || "0");
const sum = (v: Values, keys: string[]) =>
  keys.reduce((a, k) => a.plus(n(v[k])), n("0"));
export function total(v: Values) {
  return sum(v, ["amount", "vat", "isc", "fees", "tip"]);
}
export function summaryOnly(v: Values) {
  return v.ncf.startsWith("B02") && n(v.amount).lt(250000);
}
const ncf = /^(B\d{10}|E\d{12})$/;
function date(s: string) {
  if (!/^20\d\d-\d\d-\d\d$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
export function code(i: number) {
  return String(i + 1).padStart(2, "0");
}
export class InvalidVoucher extends Error {}
function invalid(message: string): never {
  throw new InvalidVoucher(message);
}

export function normalize(report: Format, period: string, input: Values) {
  const buy = report === "606";
  if (!periods.test(period)) invalid("Período inválido.");
  const v: Values = {};
  for (const k of columns[report]) {
    const value = (input[k] ?? "").trim();
    if (metadata.includes(k)) {
      if (/[|\r\n]/.test(value)) invalid("Carácter no válido.");
      v[k] = value.toUpperCase();
    } else {
      if (value && !/^\d{1,13}(\.\d{1,2})?$/.test(value))
        invalid("Importe inválido: " + label(k, report));
      v[k] = value ? n(value).toFixed(2) : "";
    }
  }
  v.name = (input.name ?? "").trim().slice(0, 150);
  v.party = v.party.replace(/[ -]/g, "");
  if (!ncf.test(v.ncf))
    invalid("Usa un NCF B de 11 caracteres o un e-NCF E de 13.");
  if (!buy && v.ncf.startsWith("E"))
    invalid(
      "Los e-CF emitidos se concilian aparte. No se incluyen en el TXT 607.",
    );
  const prefix = v.ncf.slice(0, 3);
  if (
    !(
      buy
        ? /^(B(01|03|04|11|13|14|15|17)|E(31|33|34|41|43|44|45|47))$/
        : /^B(01|02|03|04|14|15|16)$/
    ).test(prefix)
  )
    invalid("Tipo de comprobante no admitido para este formato.");
  const note = /^(B0[34]|E3[34])$/.test(prefix);
  if (note && (!ncf.test(v.reference) || v.reference === v.ncf))
    invalid("La nota requiere el NCF original.");
  if (!note && v.reference) invalid("Solo una nota modifica otro comprobante.");
  if (!date(v.issued) || v.issued.slice(0, 7) > period)
    invalid("Verifica la fecha del comprobante.");
  if (
    v.paid &&
    (!date(v.paid) || v.paid < v.issued || v.paid.slice(0, 7) !== period)
  )
    invalid(
      "La fecha de pago o retención debe estar en el período y no puede preceder a la emisión.",
    );
  const retained = n(v.held).plus(n(v.isr)).gt(0);
  if (retained && !v.paid) invalid("Indica la fecha de pago o retención.");
  if (!buy && v.paid && !retained)
    invalid("La fecha de retención requiere un importe retenido.");
  if (v.issued.slice(0, 7) !== period && !retained)
    invalid("Un comprobante anterior requiere una retención del período.");
  if (!/^(0[1-9]|10|11)$/.test(v.category) || (!buy && Number(v.category) > 6))
    invalid("Selecciona el tipo de operación.");
  if (buy) {
    if (!/^0[1-7]$/.test(v.payment)) invalid("Selecciona la forma de pago.");
    if (v.payment === "04" && (v.paid || retained))
      invalid(
        "La compra a crédito se registra sin pago ni retenciones. Al pagar, indica el medio utilizado.",
      );
    if (
      (v.retention && !/^(0[1-9]|1[0-9])$/.test(v.retention)) ||
      Boolean(v.retention) !== n(v.isr).gt(0)
    )
      invalid("Indica el código de dos dígitos solo si hay ISR retenido.");
    v.amount = sum(v, ["goods", "services"]).toFixed(2);
    if (sum(v, ["cost", "proportional"]).gt(n(v.vat)))
      invalid(
        "El ITBIS al costo y proporcional no puede superar el facturado.",
      );
    v.advance = n(v.vat).minus(n(v.cost)).toFixed(2);
  } else {
    if (!sum(v, Object.keys(tender)).eq(total(v)))
      invalid(
        "Los medios de pago deben sumar RD$ " +
          total(v).toFixed(2) +
          " (incluidos impuestos y propina).",
      );
    if (n(v.credit).gt(0) && retained && period === v.issued.slice(0, 7))
      invalid(
        "Verifica la retención de una venta a crédito en el mes de emisión.",
      );
  }
  if (!n(v.amount).gt(0))
    invalid("El monto sin impuestos debe ser mayor que cero.");
  if (n(v.held).gt(n(v.vat))) invalid("El ITBIS retenido supera el facturado.");
  if (!v.party && !buy && summaryOnly(v)) v.identity = "";
  else if (!(
    (v.identity === "1" && /^\d{9}$/.test(v.party)) ||
    (v.identity === "2" && /^\d{11}$/.test(v.party)) ||
    (!buy && v.identity === "3" && /^[A-Z0-9]{3,20}$/.test(v.party))
  ))
    invalid(
      "Verifica el RNC de 9 dígitos, la cédula de 11 o el documento extranjero.",
    );
  return v;
}

export function totals(records: Values[], key: string) {
  return records
    .reduce((s, v) => s.plus(n(v[key]).times(signed(v))), n("0"))
    .toFixed(2);
}
export function exportData(
  report: Format,
  period: string,
  rnc: string,
  records: Values[],
) {
  if (!/^\d{9}(\d{2})?$/.test(rnc) || !periods.test(period))
    invalid("Verifica el RNC y período.");
  const seen = new Set<string>();
  const rows = records.map((r) => {
    const v = normalize(report, period, r);
    const key = (report === "606" ? v.party : "") + v.ncf;
    if (seen.has(key)) invalid("NCF duplicado: " + v.ncf);
    seen.add(key);
    return v;
  });
  const detail = rows.filter((v) => report === "606" || !summaryOnly(v));
  const consumption = rows.filter(
    (v) => v.ncf.startsWith("B02") && v.issued.slice(0, 7) === period,
  );
  const header = [report, rnc, period.replace("-", ""), detail.length].join(
    "|",
  );
  const lines = detail.map((v) =>
    columns[report]
      .map((k) =>
        ["issued", "paid"].includes(k) ? v[k].replaceAll("-", "") : v[k],
      )
      .join("|"),
  );
  const summary = [
    "amount",
    "vat",
    "isc",
    "fees",
    "tip",
    ...Object.keys(tender),
  ].map((k) => [label(k, report), totals(consumption, k)]);
  return {
    txt: detail.length ? [header, ...lines].join("\r\n") + "\r\n" : "",
    count: detail.length,
    consumption: consumption.length,
    summary,
    sheet: csv([
      [report, "Borrador", rnc, period],
      ["Nombre", "Destino", ...columns[report].map((k) => label(k, report))],
      ...rows.map((v) => [
        v.name,
        report === "607" && summaryOnly(v) ? "Solo resumen" : "TXT",
        ...columns[report].map((k) => v[k]),
      ]),
      ...(consumption.length
        ? [[], ["Resumen de consumo", String(consumption.length)], ...summary]
        : []),
    ]),
  };
}
