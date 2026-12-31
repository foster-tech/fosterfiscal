"use client";

import { useState } from "react";
import { Icon, type IconName } from "./icon";

const views = [
  {
    name: "Clientes",
    icon: "user",
    description:
      "Guarda el RNC o la cédula y los datos de contacto de cada cliente. Al facturar, selecciona su nombre para completar los datos.",
    heading: "Directorio de clientes",
    columns: ["Cliente", "Identificación", "Tipo"],
    rows: [
      ["Casa Mella SRL", "1-•••-••••1-2", "RNC"],
      ["Ana García", "001-•••••32-1", "Cédula"],
      ["Estudio Coral SRL", "1-•••-••••5-3", "RNC"],
    ],
    note: "Los datos se guardan por empresa.",
  },
  {
    name: "Inventario",
    icon: "box",
    description:
      "Consulta las existencias y revisa las entradas y salidas. Combina productos y servicios en una factura y descuenta solo los productos.",
    heading: "Productos y servicios",
    columns: ["Concepto", "Disponible", "Precio"],
    rows: [
      ["Lámpara", "12 uds.", "RD$ 2,500"],
      ["Bombilla LED", "48 uds.", "RD$ 350"],
      ["Instalación", "Servicio", "RD$ 1,500"],
    ],
    note: "El inventario se actualiza cuando la DGII acepta la factura.",
  },
  {
    name: "Reportes fiscales",
    icon: "document",
    description:
      "Registra compras y ventas para preparar los formatos 606 y 607. Revisa los borradores del IT-1 y el IR-2 con tu contador antes de declarar.",
    heading: "Reportes por período",
    columns: ["Reporte", "Período", "Archivo"],
    rows: [
      ["606 · Compras", "Mensual", "TXT y CSV"],
      ["607 · Ventas", "Mensual", "TXT y CSV"],
      ["IT-1 · ITBIS", "Mensual", "CSV"],
      ["IR-2 · Renta", "Anual", "CSV"],
    ],
    note: "Los borradores requieren revisión y validación. No se envían a la DGII.",
  },
] satisfies {
  name: string;
  icon: IconName;
  description: string;
  heading: string;
  columns: string[];
  rows: string[][];
  note: string;
}[];

export function ManagementPreview() {
  const [index, select] = useState(0);
  const view = views[index];
  return (
    <div className="management-preview">
      <div
        role="group"
        aria-label="Explorar funciones"
        className="management-options"
      >
        {views.map((item, i) => (
          <button
            key={item.name}
            type="button"
            onClick={() => select(i)}
            aria-pressed={i === index}
            aria-controls="management-example"
          >
            <Icon name={item.icon} />
            <span>
              <strong>{item.name}</strong>
              <span>{item.description}</span>
            </span>
            <Icon name="chevron" />
          </button>
        ))}
      </div>
      <p className="mobile-description">{view.description}</p>
      <div
        className="management-scene"
        id="management-example"
        aria-live="polite"
        aria-atomic="true"
      >
        <div className="management-card">
          <div className="management-title">
            <span>
              <Icon name={view.icon} />
              {view.heading}
            </span>
            <small>Ejemplo</small>
          </div>
          <table aria-label={view.heading}>
            <thead>
              <tr>
                {view.columns.map((c) => (
                  <th scope="col" key={c}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.rows.map(([name, detail, value]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td>{detail}</td>
                  <td>{value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>{view.note}</p>
        </div>
      </div>
    </div>
  );
}
