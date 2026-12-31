"use client";
import { useState } from "react";
import { Icon } from "@/components/icon";
import { enroll } from "./actions";

export function EnrollmentForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const consent = new FormData(event.currentTarget).get("consent") === "yes";
    if (!consent || busy) return;
    setBusy(true);
    setError(false);
    try {
      const data = await enroll(consent);
      if (!data) {
        window.location.assign("/registro/empresa");
        return;
      }
      const form = document.createElement("form");
      form.action = data.action;
      form.method = "post";
      for (const [name, value] of Object.entries(data.fields)) {
        const field = document.createElement("input");
        field.type = "hidden";
        field.name = name;
        field.value = value;
        form.appendChild(field);
      }
      document.body.appendChild(form);
      form.submit();
      form.remove();
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} method="post">
      <label>
        <input required type="checkbox" value="yes" name="consent" />
        <span>
          Autorizo que AZUL guarde mi tarjeta para Fiscal Simple. Entiendo que
          este registro no activa una suscripción de pago.
        </span>
      </label>
      {error && (
        <p className="form-error" role="alert">
          No pudimos abrir AZUL. Vuelve a intentarlo.
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="button primary wide large"
      >
        {busy ? "Abriendo AZUL…" : "Registrar tarjeta en AZUL"}{" "}
        <Icon name="arrow" />
      </button>
    </form>
  );
}
