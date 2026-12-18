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
        if (result.error) throw new Error("No fue posible crear tu cuenta. Verifica los datos o utiliza otro correo electrónico.");
        router.push("/registro/empresa");
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) throw new Error("Correo electrónico o contraseña incorrectos.");
        router.push(nextPath);
      }
      router.refresh();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : "No fue posible continuar.");
      setLoading(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      {mode === "register" && (
        <label className="field">
          <span>Tu nombre</span>
          <input name="name" autoComplete="name" minLength={2} maxLength={100} placeholder="Nombre y apellido" required />
        </label>
      )}
      <label className="field">
        <span>Correo electrónico corporativo</span>
        <input name="email" type="email" autoComplete="email" placeholder="tu@empresa.com" required />
      </label>
      <label className="field">
        <span>Contraseña</span>
        <input
          name="password"
          type="password"
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          minLength={10}
          maxLength={128}
          placeholder="Mínimo 10 caracteres"
          required
        />
      </label>
      {mode === "register" && <p className="field-hint">Usa 10 caracteres o más. Recomendamos letras, números y símbolos.</p>}
      {error && <div className="form-error" role="alert">{error}</div>}
      <button className="button primary wide" disabled={loading} type="submit">
        {loading ? <span className="spinner" /> : <>{mode === "login" ? "Ingresar al portal" : "Crear mi cuenta"}<Icon name="arrow" /></>}
      </button>
      <p className="auth-switch">
        {mode === "login" ? "¿Aún no tienes una cuenta?" : "¿Ya tienes una cuenta?"}{" "}
        <Link href={mode === "login" ? "/registro" : "/login"}>
          {mode === "login" ? "Regístrate" : "Iniciar sesión"}
        </Link>
      </p>
    </form>
  );
}
