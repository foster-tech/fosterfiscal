import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";

import {
  decryptTenantSecrets,
  encryptTenantSecrets,
  TenantSecretConfigurationError,
} from "./crypto";
import { fiscalTenantOnboardingSchema } from "./onboarding";

const TENANT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

test("cifra credenciais por empresa e ambiente", () => {
  const masterKey = randomBytes(32).toString("base64");
  const secrets = {
    p12Base64: "cGtjczEy",
    certificatePassword: "segredo",
    confirmationSecret: "confirmacao-com-mais-de-trinta-e-dois-caracteres",
    storageEncryptionKeyBase64: randomBytes(32).toString("base64"),
  };
  const encrypted = encryptTenantSecrets(secrets, TENANT_ID, "ecf", masterKey);
  assert.notEqual(encrypted.ciphertext.toString("utf8"), JSON.stringify(secrets));
  assert.deepEqual(
    decryptTenantSecrets(encrypted, TENANT_ID, "ecf", masterKey),
    secrets,
  );
});

test("AAD impede abrir credenciais para outra empresa", () => {
  const masterKey = randomBytes(32).toString("base64");
  const encrypted = encryptTenantSecrets({
    p12Base64: "cGtjczEy",
    certificatePassword: "segredo",
    confirmationSecret: "confirmacao-com-mais-de-trinta-e-dois-caracteres",
    storageEncryptionKeyBase64: randomBytes(32).toString("base64"),
  }, TENANT_ID, "ecf", masterKey);
  assert.throws(
    () => decryptTenantSecrets(
      encrypted,
      "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      "ecf",
      masterKey,
    ),
    TenantSecretConfigurationError,
  );
});

test("onboarding de producao exige confirmacao explicita", () => {
  const parsed = fiscalTenantOnboardingSchema.safeParse({
    slug: "cliente-teste",
    issuer: {
      rnc: "133286556",
      legalName: "Cliente Teste SRL",
      address: "Santo Domingo",
    },
    environment: "ecf",
    submissionEnabled: true,
    certificate: { p12Base64: "QUJD", password: "segredo" },
  });
  assert.equal(parsed.success, false);
  if (!parsed.success) {
    assert.ok(parsed.error.issues.some((issue) => issue.path[0] === "productionConfirmation"));
  }
});

test("faixa deve corresponder ao tipo de e-NCF", () => {
  const parsed = fiscalTenantOnboardingSchema.safeParse({
    slug: "cliente-teste",
    issuer: {
      rnc: "133286556",
      legalName: "Cliente Teste SRL",
      address: "Santo Domingo",
    },
    environment: "testecf",
    certificate: { p12Base64: "QUJD", password: "segredo" },
    ranges: [{
      documentType: 31,
      prefix: "E34",
      authorizationNumber: "6000000001",
      startNumber: 1,
      endNumber: 5,
      expiresOn: "2027-12-31",
    }],
  });
  assert.equal(parsed.success, false);
});
