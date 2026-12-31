"use client";

import Link from "next/link";
import { useState } from "react";
import { Icon } from "./icon";

const examples = [
  { name: "Servicios", description: "la instalación", goods: false, service: true },
  { name: "Productos", description: "dos lámparas", goods: true, service: false },
  { name: "Venta mixta", description: "dos lámparas y la instalación", goods: true, service: true },
];

export function InvoiceExample() {
  const [index, setIndex] = useState(2);
  const [preview, setPreview] = useState(false);
  const example = examples[index];
  const total = (example.goods ? 5000 : 0) + (example.service ? 1500 : 0);

  return (
    <div className="sample">
      <div className="sample-box">
        <div className="sample-title">
          <span aria-hidden="true" />
          {preview ? "Borrador de ejemplo" : "Prueba con un ejemplo"}
        </div>
        <div aria-live="polite">
          {preview ? (
            <div className="sample-preview">
              <strong>Casa Mella SRL</strong>
              {example.goods && <p>2 × Lámpara <span>RD$ 5,000.00</span></p>}
              {example.service && <p>1 × Instalación <span>RD$ 1,500.00</span></p>}
              <p><b>Total con ITBIS</b><b>RD$ {total.toLocaleString("en-US")}.00</b></p>
              <small>Simulación local. No se envía a la DGII.</small>
            </div>
          ) : (
            <p className="sample-text">Factura a Casa Mella SRL {example.description}.</p>
          )}
        </div>
        <div className="sample-actions">
          {preview ? (
            <>
              <button type="button" onClick={() => setPreview(false)}>Volver al ejemplo</button>
              <Link className="button primary" href="/registro">Crear cuenta <Icon name="arrow" /></Link>
            </>
          ) : (
            <>
              <Link href="/login">Iniciar sesión</Link>
              <button type="button" className="button primary" onClick={() => setPreview(true)}>
                Preparar borrador <Icon name="arrow" />
              </button>
            </>
          )}
        </div>
      </div>
      <div className="sample-options" role="group" aria-label="Tipo de ejemplo">
        {examples.map((item, i) => (
          <button type="button" key={item.name} aria-pressed={index === i} onClick={() => { setIndex(i); setPreview(false); }}>
            <Icon name={i === 0 ? "settings" : i === 1 ? "box" : "layers"} /> {item.name}
          </button>
        ))}
      </div>
    </div>
  );
}
