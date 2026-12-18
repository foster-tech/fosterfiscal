"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "./icon";

type ClientSequence = {
  id: string;
  environment: "testecf" | "ecf";
  documentType: 31 | 34;
  prefix: "E31" | "E34";
  requestNumber: string | null;
  authorizationNumber: string | null;
  approvedOn: string | null;
  startNumber: number;
  nextNumber: number;
  endNumber: number;
  expiresOn: string | null;
  active: boolean;
};

function encf(prefix: string, number: number): string {
  return `${prefix}${String(number).padStart(10, "0")}`;
}

export function SequenceManager({ sequences }: { sequences: ClientSequence[] }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [type, setType] = useState<31 | 34>(31);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const start = Number(form.get("startNumber"));
    const response = await fetch("/api/portal/sequences", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        environment: String(form.get("environment")), documentType: type,
        requestNumber: String(form.get("requestNumber") ?? "") || undefined,
        authorizationNumber: String(form.get("authorizationNumber") ?? ""),
        approvedOn: String(form.get("approvedOn") ?? "") || undefined,
        startNumber: start, nextNumber: start,
        endNumber: Number(form.get("endNumber")),
        expiresOn: String(form.get("expiresOn") ?? "") || null,
      }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) {
      setError(result.error ?? "Não foi possível cadastrar a faixa.");
      setLoading(false);
      return;
    }
    setCreating(false); setLoading(false); router.refresh();
  }

  async function deactivate(id: string) {
    if (!window.confirm("Desativar esta faixa? Nenhum novo e-NCF será reservado nela.")) return;
    const response = await fetch(`/api/portal/sequences/${id}`, { method: "DELETE" });
    if (!response.ok) { const result = await response.json() as { error?: string }; setError(result.error ?? "Não foi possível desativar a faixa."); return; }
    router.refresh();
  }

  return (
    <>
      <div className="panel-toolbar"><div><h2>Faixas autorizadas pela DGII</h2><p>Controle a numeração disponível para cada tipo de comprovante.</p></div><button className="button primary" type="button" onClick={() => setCreating(true)}><Icon name="plus" />Adicionar faixa</button></div>
      {error && <div className="form-error" role="alert">{error}</div>}
      <div className="data-card">
        {sequences.length === 0 ? <div className="empty-state"><span><Icon name="code" /></span><h3>Nenhuma faixa cadastrada</h3><p>Cadastre as autorizações emitidas pela DGII antes de transmitir documentos.</p><button className="button secondary" onClick={() => setCreating(true)} type="button">Adicionar faixa</button></div> :
          <div className="sequence-grid">{sequences.map((sequence) => {
            const available = Math.max(sequence.endNumber - sequence.nextNumber + 1, 0);
            const total = Math.max(sequence.endNumber - sequence.startNumber + 1, 1);
            const usedPercent = Math.min(100, Math.round(((total - available) / total) * 100));
            return <article className={sequence.active ? "sequence-card" : "sequence-card inactive"} key={sequence.id}>
              <div className="sequence-head"><span className={`document-type type-${sequence.documentType}`}>{sequence.prefix}</span><div><strong>{sequence.documentType === 31 ? "Factura de Crédito Fiscal" : "Nota de Crédito"}</strong><small>{sequence.environment === "ecf" ? "Produção DGII" : "Ambiente de teste"}</small></div><span className={sequence.active ? "status-pill success" : "status-pill neutral"}>{sequence.active ? "Ativa" : "Inativa"}</span></div>
              <dl className="sequence-details"><div><dt>Próximo e-NCF</dt><dd>{encf(sequence.prefix, sequence.nextNumber)}</dd></div><div><dt>Disponíveis</dt><dd>{available.toLocaleString("pt-BR")} de {total.toLocaleString("pt-BR")}</dd></div><div><dt>Autorização</dt><dd>{sequence.authorizationNumber ?? "—"}</dd></div><div><dt>Vencimento</dt><dd>{sequence.expiresOn ? new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(sequence.expiresOn)) : "Sem vencimento"}</dd></div></dl>
              <div className="sequence-progress"><span style={{ width: `${usedPercent}%` }} /><small>{usedPercent}% utilizado</small></div>
              {sequence.active && <button type="button" className="text-button danger" onClick={() => deactivate(sequence.id)}>Desativar faixa</button>}
            </article>;
          })}</div>
        }
      </div>
      {creating && <div className="modal-layer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreating(false); }}><div className="modal wide-modal" role="dialog" aria-modal="true" aria-labelledby="sequence-title">
        <div className="modal-head"><div><span className="modal-icon"><Icon name="code" /></span><div><h2 id="sequence-title">Adicionar faixa fiscal</h2><p>Copie os dados exatamente como aparecem na autorização da DGII.</p></div></div><button type="button" onClick={() => setCreating(false)} aria-label="Fechar"><Icon name="x" /></button></div>
        <form onSubmit={create}><div className="modal-body"><div className="form-grid two">
          <label className="field"><span>Ambiente</span><select name="environment" defaultValue="ecf"><option value="ecf">Produção DGII</option><option value="testecf">Teste / homologação</option></select></label>
          <label className="field"><span>Tipo de comprovante</span><select value={type} onChange={(e) => setType(Number(e.target.value) as 31 | 34)}><option value={31}>E31 — Factura de Crédito Fiscal</option><option value={34}>E34 — Nota de Crédito</option></select></label>
          <label className="field"><span>Nº da solicitação <small>opcional</small></span><input name="requestNumber" maxLength={20} /></label>
          <label className="field"><span>Nº da autorização</span><input name="authorizationNumber" maxLength={20} required /></label>
          <label className="field"><span>Data de aprovação <small>opcional</small></span><input name="approvedOn" type="date" /></label>
          <label className="field"><span>Data de vencimento {type === 31 ? "" : <small>opcional</small>}</span><input name="expiresOn" type="date" required={type === 31} /></label>
          <label className="field"><span>Número inicial</span><div className="input-prefix sequence-prefix"><span>E{type}</span><input name="startNumber" type="number" min="1" max="9999999999" required /></div></label>
          <label className="field"><span>Número final</span><div className="input-prefix sequence-prefix"><span>E{type}</span><input name="endNumber" type="number" min="1" max="9999999999" required /></div></label>
        </div>{error && <div className="form-error" role="alert">{error}</div>}</div>
        <div className="modal-actions"><button className="button ghost" type="button" onClick={() => setCreating(false)}>Cancelar</button><button className="button primary" disabled={loading} type="submit">{loading ? <span className="spinner" /> : "Salvar faixa"}</button></div></form>
      </div></div>}
    </>
  );
}
