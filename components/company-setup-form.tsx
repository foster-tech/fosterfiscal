"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "./icon";

function slugify(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
}

export function CompanySetupForm() {
  const router = useRouter();
  const [legalName, setLegalName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/portal/setup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        legalName,
        slug,
        rnc: String(form.get("rnc") ?? ""),
        address: String(form.get("address") ?? ""),
        additionalInformation: String(form.get("additionalInformation") ?? "") || undefined,
      }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "No fue posible registrar la empresa.");
      setLoading(false);
      return;
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form className="setup-form" onSubmit={submit}>
      <div className="form-grid two">
        <label className="field span-two">
          <span>Razón social</span>
          <input
            value={legalName}
            onChange={(event) => {
              setLegalName(event.target.value);
              if (!slugTouched) setSlug(slugify(event.target.value));
            }}
            minLength={2}
            maxLength={150}
            placeholder="Nombre legal registrado en la DGII"
            required
          />
        </label>
        <label className="field">
          <span>RNC o cédula</span>
          <input name="rnc" inputMode="numeric" placeholder="9 u 11 dígitos" required />
        </label>
        <label className="field">
          <span>Identificador de la empresa</span>
          <div className="input-prefix"><span>fosterfiscal/</span><input value={slug} onChange={(event) => { setSlug(slugify(event.target.value)); setSlugTouched(true); }} minLength={3} required /></div>
        </label>
        <label className="field span-two">
          <span>Dirección fiscal</span>
          <input name="address" minLength={5} maxLength={200} placeholder="Dirección registrada en la DGII" required />
        </label>
        <label className="field span-two">
          <span>Información adicional <small>opcional</small></span>
          <textarea name="additionalInformation" maxLength={1000} rows={3} placeholder="Ex.: Contribuyente Acogido al Régimen Simplificado de Tributación" />
        </label>
      </div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="setup-actions">
        <p><Icon name="shield" /> Tus datos permanecen aislados en un entorno exclusivo.</p>
        <button className="button primary" disabled={loading} type="submit">
          {loading ? <span className="spinner" /> : <>Crear entorno fiscal<Icon name="arrow" /></>}
        </button>
      </div>
    </form>
  );
}
