import {
  createCipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export type Mode = "test" | "live";
export function mode(): Mode | null {
  const value = process.env.AZUL_CARD_MODE;
  if (!value || value === "off") return null;
  if (value !== "test" && value !== "live")
    throw new Error("Invalid AZUL_CARD_MODE");
  if (value === "test" && process.env.VERCEL_ENV === "production")
    throw new Error("Test cards are not allowed in production");
  if (
    value === "live" &&
    process.env.VERCEL_ENV &&
    process.env.VERCEL_ENV !== "production"
  )
    throw new Error("Live cards are not allowed in preview");
  return value;
}

export function config() {
  const env = mode();
  const {
    AZUL_MERCHANT_ID: id,
    AZUL_MERCHANT_NAME: name,
    AZUL_MERCHANT_TYPE: type,
    AZUL_AUTH_KEY: authKey,
    AZUL_VAULT_KEY: key,
    BETTER_AUTH_URL: url,
  } = process.env;
  if (
    !env ||
    !id ||
    !name ||
    !type ||
    !authKey ||
    !url ||
    !key ||
    !/^[0-9a-f]{64}$/i.test(key) ||
    authKey === key
  )
    throw new Error("Incomplete AZUL configuration");
  const base = new URL(url);
  if (
    base.protocol !== "https:" ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  )
    throw new Error("A canonical HTTPS origin is required");
  return {
    env,
    id,
    name,
    type,
    authKey,
    key: Buffer.from(key, "hex"),
    origin: base.origin,
  };
}
type Config = ReturnType<typeof config>;
export const fingerprint = (value: string) =>
  createHash("sha256").update(value).digest("hex");

function signature(
  values: string[],
  key: string,
  encoding: "utf8" | "utf16le",
) {
  return createHmac("sha512", key)
    .update(Buffer.from(values.join("") + key, encoding))
    .digest();
}

// Hosted CREATE only. No amount, order or sale request.
export function enrollment(c: Config, nonce: string) {
  const page = c.env === "live" ? "pagos" : "pruebas";
  const redirect = c.origin + "/registro/tarjeta";
  const fields = {
    MerchantId: c.id,
    MerchantName: c.name,
    MerchantType: c.type,
    ApprovedUrl: c.origin + "/api/portal/card/return/" + nonce,
    TrxType: "CREATE",
    DataVaultToken: "",
    DeclinedUrl: redirect + "?estado=rechazada",
    CancelUrl: redirect + "?estado=cancelada",
    UseCustomField1: "0",
    CustomField1Label: "",
    CustomField1Value: "",
    UseCustomField2: "0",
    CustomField2Label: "",
    CustomField2Value: "",
  };
  return {
    action: "https://" + page + ".azul.com.do/PaymentPage/?Datavault=1",
    fields: {
      ...fields,
      Locale: "ES",
      AuthHash: signature(Object.values(fields), c.authKey, "utf8").toString(
        "hex",
      ),
    },
  };
}

export function verifiedToken(
  params: URLSearchParams,
  c: Config,
  now = new Date(),
) {
  const values = new Map<string, string>();
  for (const [field, value] of params) {
    const name = field.toLowerCase();
    if (values.has(name) || value.length > 512) return null;
    values.set(name, value);
  }
  const signed = [
    "isocode",
    "responsemessage",
    "errordescription",
    "cardnumber",
    "datavaulttoken",
    "datavaultexpiration",
    "datavaultbrand",
  ];
  const mac = values.get("authhash") ?? "";
  if (!/^[0-9a-f]{128}$/i.test(mac) || signed.some((k) => !values.has(k)))
    return null;
  const fields = signed.map((k) => values.get(k)!);
  if (
    !timingSafeEqual(
      signature(fields, c.authKey, "utf16le"),
      Buffer.from(mac, "hex"),
    )
  )
    return null;
  const [iso, message, error, , token, expires] = fields;
  if (
    iso !== "00" ||
    message !== "APROBADA" ||
    error ||
    !/^[a-zA-Z0-9-]{35,36}$/.test(token)
  )
    return null;
  if (
    !/^20\d\d(0[1-9]|1[0-2])$/.test(expires) ||
    expires < now.toISOString().slice(0, 7).replace("-", "")
  )
    return null;
  return { token, expires };
}

// Bind the encrypted vault reference to the account and environment.
export function protect(c: Config, userId: string, token: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", c.key, iv);
  cipher.setAAD(Buffer.from(JSON.stringify([c.env, c.id, userId])));
  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}
