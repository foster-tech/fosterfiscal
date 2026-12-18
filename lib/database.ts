import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

export function database(): ReturnType<typeof postgres> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL nao configurada");

  const configuredTimeout = Number(process.env.DATABASE_CONNECT_TIMEOUT_SECONDS ?? "10");
  const connectTimeout = Number.isInteger(configuredTimeout)
    && configuredTimeout >= 5
    && configuredTimeout <= 30
    ? configuredTimeout
    : 10;

  client ??= postgres(connectionString, {
    max: 3,
    prepare: false,
    connect_timeout: connectTimeout,
    idle_timeout: 20,
  });
  return client;
}
