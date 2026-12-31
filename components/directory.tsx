"use client";
import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { dop } from "@/lib/portal/presentation";
import type { Client, Product, Move } from "@/lib/gestion/store";
import { Icon } from "./icon";
type Row = Client | Product;
type Action = "client" | "product" | "move" | "history";
const taxes = ["", "18%", "16%", "0%", "Exento"];
const low = (p: Product) =>
  p.kind === 1 && Number(p.available) <= Number(p.minimum);
const clean = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function Directory({
  mode,
  edit,
  rows,
}: {
  mode: "client" | "product";
  edit: boolean;
  rows: Row[];
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [dialog, setDialog] = useState<{ action: Action; row?: Row }>();
  const [notice, setNotice] = useState("");
  const isClient = mode === "client";
  const filtered = rows.filter(
    (r) =>
      clean(
        "rnc" in r
          ? [r.name, r.rnc, r.email, r.phone].join(" ")
          : r.name + " " + r.sku,
      ).includes(clean(query.trim())) &&
      (!filter ||
        "rnc" in r ||
        (filter === "low" ? low(r) : String(r.kind) === filter)),
  );
  const label = isClient ? "cliente" : "artículo";
  const alerts = rows.filter((r) => "sku" in r && low(r)).length;
  return (
    <div className="portal-page fs-work">
      <header className="page-header">
        <div>
          <p className="breadcrumb">
            Operación / {isClient ? "Clientes" : "Inventario"}
          </p>
          <h1>{isClient ? "Clientes" : "Inventario"}</h1>
          <p>
            {isClient
              ? "Guarda los datos de tus clientes para reutilizarlos al facturar."
              : "Gestiona productos, servicios y existencias disponibles."}
          </p>
        </div>
        {edit && (
          <button
            className="button primary"
            onClick={() => setDialog({ action: mode })}
          >
            <Icon name="plus" />
            Nuevo {label}
          </button>
        )}
      </header>
      {notice && (
        <p role="status" className="form-success">
          {notice}
        </p>
      )}
      <section className="content-card">
        <div className="fs-tools">
          <label className="fs-search">
            <Icon name="search" />
            <input
              type="search"
              aria-label="Buscar"
              placeholder={
                isClient ? "Nombre, RNC, teléfono o correo" : "Nombre o SKU"
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {!isClient && (
            <select
              aria-label="Filtrar inventario"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">Todo el catálogo</option>
              <option value="1">Productos</option>
              <option value="2">Servicios</option>
              <option value="low">Stock bajo ({alerts})</option>
            </select>
          )}
          <span>
            {filtered.length} de {rows.length}
          </span>
          {edit && (
            <Link className="button secondary" href="/dashboard/notas/nueva">
              Nueva factura <Icon name="arrow" />
            </Link>
          )}
        </div>
        <div className="fs-table">
          <table>
            <thead>
              <tr>
                {(isClient
                  ? ["Cliente", "RNC / Cédula", "Contacto", "Dirección"]
                  : [
                      "Artículo / SKU",
                      "Precio sin ITBIS",
                      "ITBIS",
                      "Disponible",
                      "Mínimo",
                    ]
                ).map((h) => (
                  <th key={h}>{h}</th>
                ))}
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  {"rnc" in r ? (
                    <>
                      <td>
                        <strong>{r.name}</strong>
                      </td>
                      <td>{r.rnc}</td>
                      <td>
                        {r.email || "—"}
                        <small>{r.phone}</small>
                      </td>
                      <td>{r.address || "—"}</td>
                    </>
                  ) : (
                    <>
                      <td>
                        <strong>{r.name}</strong>
                        <small>
                          {r.sku} · {r.kind === 1 ? "Producto" : "Servicio"}
                        </small>
                      </td>
                      <td>{dop(r.price)}</td>
                      <td>{taxes[r.tax]}</td>
                      <td>
                        {r.kind === 1 ? (
                          <>
                            <b className={low(r) ? "fs-warn" : ""}>
                              {r.available}
                              {low(r) ? " · Bajo" : ""}
                            </b>
                            {Number(r.reserved) > 0 && (
                              <small>{r.reserved} en reserva</small>
                            )}
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>{r.kind === 1 ? r.minimum : "—"}</td>
                    </>
                  )}
                  <td>
                    <div className="fs-actions">
                      {edit && (
                        <button
                          onClick={() => setDialog({ action: mode, row: r })}
                        >
                          Editar
                        </button>
                      )}
                      {"sku" in r && r.kind === 1 && (
                        <>
                          {edit && (
                            <button
                              onClick={() =>
                                setDialog({ action: "move", row: r })
                              }
                            >
                              Movimiento
                            </button>
                          )}
                          <button
                            onClick={() =>
                              setDialog({ action: "history", row: r })
                            }
                          >
                            Historial
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <p className="fs-empty">
            {rows.length
              ? "Sin resultados. Cambia la búsqueda o el filtro."
              : edit
                ? "Crea tu primer " + label + " para comenzar."
                : "Todavía no hay registros."}
          </p>
        )}
      </section>
      {!isClient && (
        <p className="fs-note">
          Disponible = existencias menos reservas. Las facturas de producción
          vinculadas reservan al emitirse, consolidan al aceptarse y liberan al
          rechazarse. Registra las devoluciones físicas como entradas. Una nota
          de crédito por sí sola no devuelve mercancía.
        </p>
      )}
      {dialog && (
        <Editor
          {...dialog}
          close={(msg) => {
            setDialog(undefined);
            if (msg) setNotice(msg);
          }}
        />
      )}
    </div>
  );
}

function Editor({
  action,
  row,
  close,
}: {
  action: Action;
  row?: Row;
  close: (msg?: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const request = useRef("");
  const [history, setHistory] = useState<Move[]>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const c = row && "rnc" in row ? row : undefined;
  const p = row && "sku" in row ? row : undefined;
  const [kind, setKind] = useState(String(p?.kind ?? 1));
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    const controller = new AbortController();
    if (action === "history")
      fetch("/api/portal/gestion?product=" + p?.id, {
        signal: controller.signal,
      })
        .then(async (r) => {
          if (!r.ok) throw Error();
          setHistory(await r.json());
        })
        .catch(() => {
          if (!controller.signal.aborted)
            setError("No se pudo cargar el historial.");
        });
    return () => {
      controller.abort();
      modal.close();
    };
  }, [action, p?.id]);
  const label =
    action === "move"
      ? "Registrar movimiento"
      : action === "history"
        ? "Últimos 100 movimientos"
        : (row ? "Editar " : "Nuevo ") +
          (action === "client" ? "cliente" : "artículo");
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    request.current ||= crypto.randomUUID();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/portal/gestion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...fields,
          action,
          id: row?.id,
          product: p?.id,
          requestId: request.current,
        }),
      });
      if (!r.ok) {
        setError((await r.json()).error);
        return;
      }
      router.refresh();
      close("Cambios guardados.");
    } catch {
      setError("Verifica la conexión y el historial antes de reintentar.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      aria-label={label}
      ref={ref}
      className="fs-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>{label}</h2>
        <button aria-label="Cerrar" disabled={busy} onClick={() => close()}>
          <Icon name="x" />
        </button>
      </header>
      {p && (
        <p>
          {p.sku} · {p.name}
          {p.kind === 1 ? " · Disponible: " + p.available : ""}
        </p>
      )}
      {error && (
        <p role="alert" className="form-error">
          {error}
        </p>
      )}
      {action === "history" ? (
        <div className="fs-table">
          {history?.length === 0 ? (
            "Sin movimientos."
          ) : !history && !error ? (
            "Cargando…"
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Concepto</th>
                  <th>Cantidad</th>
                </tr>
              </thead>
              <tbody>
                {history?.map((h, i) => (
                  <tr key={i}>
                    <td>{h.date}</td>
                    <td>
                      {h.reason}
                      {h.pending ? " · Reserva" : ""}
                    </td>
                    <td>{h.qty}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <form onSubmit={save}>
          <fieldset className="form-grid two" disabled={busy}>
            {action === "client" ? (
              <>
                <label className="field span-two">
                  Nombre o razón social
                  <input
                    required
                    name="name"
                    maxLength={150}
                    defaultValue={c?.name}
                  />
                </label>
                <label className="field">
                  RNC o cédula
                  <input
                    required
                    name="rnc"
                    placeholder="9 u 11 dígitos"
                    maxLength={15}
                    defaultValue={c?.rnc}
                  />
                </label>
                <label className="field">
                  Teléfono
                  <input
                    name="phone"
                    type="tel"
                    maxLength={32}
                    defaultValue={c?.phone}
                  />
                </label>
                <label className="field span-two">
                  Correo electrónico
                  <input
                    name="email"
                    type="email"
                    maxLength={200}
                    defaultValue={c?.email}
                  />
                </label>
                <label className="field span-two">
                  Dirección
                  <input
                    name="address"
                    maxLength={100}
                    defaultValue={c?.address}
                  />
                </label>
              </>
            ) : action === "product" ? (
              <>
                <label className="field span-two">
                  Nombre
                  <input
                    required
                    name="name"
                    maxLength={80}
                    defaultValue={p?.name}
                  />
                </label>
                <label className="field">
                  Tipo
                  <select
                    name="kind"
                    value={kind}
                    onChange={(e) => setKind(e.target.value)}
                  >
                    {(!p || p.kind === 1) && (
                      <option value="1">Producto</option>
                    )}
                    {(!p || p.kind === 2) && (
                      <option value="2">Servicio</option>
                    )}
                  </select>
                </label>
                <label className="field">
                  Código / SKU
                  <input
                    required
                    name="sku"
                    maxLength={40}
                    defaultValue={p?.sku}
                  />
                </label>
                <label className="field">
                  Precio sin ITBIS (RD$)
                  <input
                    required
                    name="price"
                    type="number"
                    min="0"
                    step=".0001"
                    defaultValue={p?.price}
                  />
                </label>
                <label className="field">
                  ITBIS
                  <select name="tax" defaultValue={p?.tax}>
                    {taxes.map(
                      (t, i) =>
                        i > 0 && (
                          <option key={i} value={i}>
                            {t}
                          </option>
                        ),
                    )}
                  </select>
                </label>
                {kind === "1" && (
                  <>
                    {!p && (
                      <label className="field">
                        Existencia inicial
                        <input
                          name="opening"
                          required
                          type="number"
                          min="0"
                          step=".01"
                          defaultValue="0"
                        />
                      </label>
                    )}
                    <label className="field">
                      Stock mínimo
                      <input
                        name="minimum"
                        required
                        type="number"
                        min="0"
                        step=".01"
                        defaultValue={p?.minimum ?? 0}
                      />
                    </label>
                  </>
                )}
              </>
            ) : (
              <>
                <label className="field">
                  Movimiento
                  <select name="direction">
                    <option value="in">Entrada</option>
                    <option value="out">Salida</option>
                  </select>
                </label>
                <label className="field">
                  Cantidad
                  <input
                    name="qty"
                    type="number"
                    min=".01"
                    step=".01"
                    required
                  />
                </label>
                <label className="field span-two">
                  Motivo o referencia
                  <input name="reason" maxLength={150} required />
                </label>
              </>
            )}
            <div className="fs-tools span-two">
              <button
                type="button"
                className="button secondary"
                onClick={() => close()}
              >
                Cancelar
              </button>
              <button className="button primary">
                {busy ? "Guardando…" : "Guardar"}
              </button>
            </div>
          </fieldset>
        </form>
      )}
    </dialog>
  );
}
