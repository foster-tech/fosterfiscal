"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { authClient } from "@/lib/auth-client";
import { Icon } from "./icon";

export function AuthForm({ mode, nextPath = "/dashboard" }: { mode: "login" | "register"; nextPath?: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");
    try {
      if (mode === "register") {
        const name = String(form.get("name") ?? "").trim();
        const result = await authClient.signUp.email({ name, email, password });
        if (result.error) throw new Error(result.error.message ?? "Não foi possível criar sua conta.");
        router.push("/registro/empresa");
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) throw new Error("E-mail ou senha incorretos.");
        router.push(nextPath);
      }
      router.refresh();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "Não foi possível continuar.");
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      {mode === "register" && (
        <label className="field">
          <span>Seu nome</span>
          <input name="name" autoComplete="name" minLength={2} maxLength={100} placeholder="Nome e sobrenome" required />
        </label>
      )}
      <label className="field">
        <span>E-mail profissional</span>
        <input name="email" type="email" autoComplete="email" placeholder="voce@empresa.com" required />
      </label>
      <label className="field">
        <span>Senha</span>
        <input
          name="password"
          type="password"
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          minLength={10}
          maxLength={128}
          placeholder="Mínimo de 10 caracteres"
          required
        />
      </label>
      {mode === "register" && <p className="field-hint">Use 10 ou mais caracteres. Recomendamos letras, números e símbolos.</p>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button primary wide" disabled={loading} type="submit">
        {loading ? <span className="spinner" /> : <>{mode === "login" ? "Entrar no portal" : "Criar minha conta"}<Icon name="arrow" /></>}
      </button>
      <p className="auth-switch">
        {mode === "login" ? "Ainda não tem uma conta?" : "Já tem uma conta?"}{" "}
        <Link href={mode === "login" ? "/registro" : "/login"}>
          {mode === "login" ? "Cadastre-se" : "Entrar"}
        </Link>
      </p>
    </form>
  );
}
