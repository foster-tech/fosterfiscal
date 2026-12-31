import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { Pool } from "pg";

const globalAuth = globalThis as typeof globalThis & {
  fosterFiscalAuthPool?: Pool;
};

function authSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET?.trim();
  if (configured) return configured;
  if (process.env.VERCEL === "1") {
    throw new Error("BETTER_AUTH_SECRET nao configurada");
  }
  return "fosterfiscal-local-development-secret-change-me";
}

function authPool(): Pool {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL nao configurada");
  const parsedConnection = new URL(connectionString);
  const sslMode = parsedConnection.searchParams.get("sslmode")?.toLowerCase();
  if (sslMode === "prefer" || sslMode === "require" || sslMode === "verify-ca") {
    // pg 8 treats these modes as verify-full and warns on stderr. Make the
    // effective behavior explicit now so Vercel does not report a false error.
    parsedConnection.searchParams.set("sslmode", "verify-full");
  }
  globalAuth.fosterFiscalAuthPool ??= new Pool({
    connectionString: parsedConnection.toString(),
    max: 3,
    connectionTimeoutMillis: 10_000,
    idleTimeoutMillis: 20_000,
  });
  return globalAuth.fosterFiscalAuthPool;
}

function authBaseUrl(): string {
  const configured = process.env.BETTER_AUTH_URL?.trim();
  if (configured) return configured;
  if (process.env.VERCEL === "1") {
    throw new Error("BETTER_AUTH_URL nao configurada");
  }
  return "http://localhost:3000";
}

export const auth = betterAuth({
  appName: "Fiscal Simple",
  baseURL: authBaseUrl(),
  secret: authSecret(),
  database: authPool(),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    maxPasswordLength: 128,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7,
    updateAge: 60 * 60 * 24,
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5,
    },
  },
  rateLimit: {
    enabled: true,
    window: 60,
    max: 20,
    storage: "database",
  },
  advanced: {
    cookiePrefix: "fosterfiscal",
    useSecureCookies: process.env.NODE_ENV === "production",
  },
  plugins: [nextCookies()],
});
