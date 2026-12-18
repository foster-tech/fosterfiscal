import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";

import type { SubmissionEnvironment } from "@/lib/dgii/ecf/submission-types";
import type { TenantSecretBundle } from "./types";

export class TenantSecretConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TenantSecretConfigurationError";
  }
}

export type EncryptedTenantSecrets = {
  ciphertext: Buffer;
  iv: Buffer;
  authTag: Buffer;
};

function decodeCanonicalKey(value: string | undefined): Buffer {
  const normalized = value?.trim() ?? "";
  if (!/^[A-Za-z0-9+/]{43}=$/.test(normalized)) {
    throw new TenantSecretConfigurationError(
      "FISCAL_TENANT_MASTER_KEY_BASE64 deve conter exatamente 32 bytes em Base64",
    );
  }
  const key = Buffer.from(normalized, "base64");
  if (key.length !== 32 || key.toString("base64") !== normalized) {
    throw new TenantSecretConfigurationError(
      "FISCAL_TENANT_MASTER_KEY_BASE64 deve conter exatamente 32 bytes em Base64",
    );
  }
  return key;
}

function aad(tenantId: string, environment: SubmissionEnvironment): Buffer {
  return Buffer.from(`fosterfiscal:tenant:${tenantId}:${environment}:v1`, "utf8");
}

function validateBundle(value: unknown): TenantSecretBundle {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new TenantSecretConfigurationError("Credenciais fiscais cifradas invalidas");
  }
  const source = value as Record<string, unknown>;
  const fields = [
    "p12Base64",
    "certificatePassword",
    "confirmationSecret",
    "storageEncryptionKeyBase64",
  ] as const;
  for (const field of fields) {
    if (typeof source[field] !== "string" || source[field].length === 0) {
      throw new TenantSecretConfigurationError("Credenciais fiscais cifradas incompletas");
    }
  }
  if ((source.confirmationSecret as string).length < 32) {
    throw new TenantSecretConfigurationError("Segredo de confirmacao fiscal invalido");
  }
  return {
    p12Base64: source.p12Base64 as string,
    certificatePassword: source.certificatePassword as string,
    confirmationSecret: source.confirmationSecret as string,
    storageEncryptionKeyBase64: source.storageEncryptionKeyBase64 as string,
  };
}

export function encryptTenantSecrets(
  secrets: TenantSecretBundle,
  tenantId: string,
  environment: SubmissionEnvironment,
  masterKeyBase64 = process.env.FISCAL_TENANT_MASTER_KEY_BASE64,
): EncryptedTenantSecrets {
  const key = decodeCanonicalKey(masterKeyBase64);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad(tenantId, environment));
  const plaintext = Buffer.from(JSON.stringify(secrets), "utf8");
  try {
    return {
      ciphertext: Buffer.concat([cipher.update(plaintext), cipher.final()]),
      iv,
      authTag: cipher.getAuthTag(),
    };
  } finally {
    plaintext.fill(0);
    key.fill(0);
  }
}

export function decryptTenantSecrets(
  encrypted: EncryptedTenantSecrets,
  tenantId: string,
  environment: SubmissionEnvironment,
  masterKeyBase64 = process.env.FISCAL_TENANT_MASTER_KEY_BASE64,
): TenantSecretBundle {
  const key = decodeCanonicalKey(masterKeyBase64);
  try {
    const decipher = createDecipheriv("aes-256-gcm", key, encrypted.iv);
    decipher.setAAD(aad(tenantId, environment));
    decipher.setAuthTag(encrypted.authTag);
    const plaintext = Buffer.concat([
      decipher.update(encrypted.ciphertext),
      decipher.final(),
    ]);
    try {
      return validateBundle(JSON.parse(plaintext.toString("utf8")));
    } finally {
      plaintext.fill(0);
    }
  } catch (error: unknown) {
    if (error instanceof TenantSecretConfigurationError) throw error;
    throw new TenantSecretConfigurationError(
      "Nao foi possivel decifrar as credenciais fiscais da empresa",
    );
  } finally {
    key.fill(0);
  }
}
