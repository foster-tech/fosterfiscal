import { randomBytes, randomUUID, X509Certificate } from "node:crypto";

import { z } from "zod";

import { database } from "@/lib/database";
import { loadSigningMaterial } from "@/lib/dgii/xml-signature";
import { FISCAL_SCOPES } from "./constants";
import { encryptTenantSecrets } from "./crypto";
import { hashFiscalApiToken } from "./repository";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use AAAA-MM-DD");
const rangeSchema = z.object({
  documentType: z.union([z.literal(31), z.literal(34)]),
  prefix: z.enum(["E31", "E34"]),
  requestNumber: z.string().min(1).max(20).optional(),
  authorizationNumber: z.string().min(1).max(20),
  approvedOn: isoDate.optional(),
  startNumber: z.number().int().min(1).max(9_999_999_999),
  nextNumber: z.number().int().min(1).max(9_999_999_999).optional(),
  endNumber: z.number().int().min(1).max(9_999_999_999),
  expiresOn: isoDate.nullable().optional(),
}).strict().superRefine((range, context) => {
  if (range.prefix !== `E${range.documentType}`) {
    context.addIssue({
      code: "custom",
      path: ["prefix"],
      message: "O prefixo deve corresponder ao tipo de documento",
    });
  }
  const nextNumber = range.nextNumber ?? range.startNumber;
  if (range.endNumber < range.startNumber || nextNumber < range.startNumber || nextNumber > range.endNumber) {
    context.addIssue({
      code: "custom",
      path: ["endNumber"],
      message: "Os limites inicial, proximo e final da faixa sao invalidos",
    });
  }
  if (range.documentType === 31 && !range.expiresOn) {
    context.addIssue({
      code: "custom",
      path: ["expiresOn"],
      message: "A faixa E31 exige data de vencimento",
    });
  }
});

export const fiscalTenantOnboardingSchema = z.object({
  slug: z.string().min(3).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  issuer: z.object({
    rnc: z.string().regex(/^(?:\d{9}|\d{11})$/),
    legalName: z.string().min(1).max(150),
    address: z.string().min(1).max(200),
    additionalInformation: z.string().min(1).max(1000).optional(),
  }).strict(),
  environment: z.enum(["testecf", "ecf"]),
  submissionEnabled: z.boolean().default(false),
  productionConfirmation: z.literal("HABILITAR PRODUCAO DGII").optional(),
  certificate: z.object({
    p12Base64: z.string().min(4).max(400_000),
    password: z.string().min(1).max(500),
  }).strict(),
  ranges: z.array(rangeSchema).max(100).default([]),
  apiKey: z.object({
    name: z.string().min(1).max(100).default("Agente principal"),
    scopes: z.array(z.enum(FISCAL_SCOPES)).min(1).max(FISCAL_SCOPES.length)
      .default([...FISCAL_SCOPES]),
    expiresAt: z.string().datetime({ offset: true }).nullable().optional(),
  }).strict().default({ name: "Agente principal", scopes: [...FISCAL_SCOPES] }),
}).strict().superRefine((input, context) => {
  if (
    input.environment === "ecf"
    && input.submissionEnabled
    && input.productionConfirmation !== "HABILITAR PRODUCAO DGII"
  ) {
    context.addIssue({
      code: "custom",
      path: ["productionConfirmation"],
      message: "Confirme explicitamente a habilitacao da producao DGII",
    });
  }
  const authorizations = new Set<string>();
  for (const [index, range] of input.ranges.entries()) {
    if (authorizations.has(range.authorizationNumber)) {
      context.addIssue({
        code: "custom",
        path: ["ranges", index, "authorizationNumber"],
        message: "Numero de autorizacao repetido",
      });
    }
    authorizations.add(range.authorizationNumber);
    for (const [otherIndex, other] of input.ranges.entries()) {
      if (otherIndex >= index || other.prefix !== range.prefix) continue;
      if (range.startNumber <= other.endNumber && range.endNumber >= other.startNumber) {
        context.addIssue({
          code: "custom",
          path: ["ranges", index],
          message: "A faixa se sobrepoe a outra faixa informada",
        });
      }
    }
  }
});

export type FiscalTenantOnboardingInput = z.infer<typeof fiscalTenantOnboardingSchema>;

export class FiscalTenantOnboardingError extends Error {
  constructor(
    public readonly code: "invalid_input" | "conflict" | "configuration",
    message: string,
    public readonly httpStatus: number,
    public readonly issues: z.core.$ZodIssue[] = [],
  ) {
    super(message);
    this.name = "FiscalTenantOnboardingError";
  }
}

type TenantRow = {
  id: string;
  slug: string;
  issuer_rnc: string;
};

function token(environment: "testecf" | "ecf"): string {
  return `ff_${environment}_${randomBytes(32).toString("base64url")}`;
}

function databaseConflict(error: unknown): boolean {
  return Boolean(
    error
    && typeof error === "object"
    && "code" in error
    && (error as { code?: unknown }).code === "23505",
  );
}

export async function onboardFiscalTenant(raw: unknown) {
  const parsed = fiscalTenantOnboardingSchema.safeParse(raw);
  if (!parsed.success) {
    throw new FiscalTenantOnboardingError(
      "invalid_input",
      "Os dados da empresa nao passaram na validacao",
      400,
      parsed.error.issues,
    );
  }
  const input = parsed.data;

  const signingMaterial = await loadSigningMaterial(
    input.certificate.p12Base64,
    input.certificate.password,
  );
  const certificate = new X509Certificate(signingMaterial.certificatePem);
  const rawApiToken = token(input.environment);
  const apiKeyId = randomUUID();
  const sql = database();

  try {
    const result = await sql.begin(async (transaction) => {
      const existing = await transaction<TenantRow[]>`
        SELECT id, slug, issuer_rnc
        FROM fiscal_tenants
        WHERE slug = ${input.slug} OR issuer_rnc = ${input.issuer.rnc}
        FOR UPDATE
      `;
      if (existing.length > 1) {
        throw new FiscalTenantOnboardingError(
          "conflict",
          "O slug e o RNC pertencem a empresas diferentes",
          409,
        );
      }
      const current = existing[0];
      if (current && (current.slug !== input.slug || current.issuer_rnc !== input.issuer.rnc)) {
        throw new FiscalTenantOnboardingError(
          "conflict",
          "O slug ou o RNC ja esta cadastrado para outra empresa",
          409,
        );
      }
      const tenantId = current?.id ?? randomUUID();
      if (current) {
        await transaction`
          UPDATE fiscal_tenants SET
            legal_name = ${input.issuer.legalName},
            address = ${input.issuer.address},
            additional_information = ${input.issuer.additionalInformation ?? null},
            updated_at = NOW()
          WHERE id = ${tenantId}
        `;
      } else {
        await transaction`
          INSERT INTO fiscal_tenants (
            id, slug, issuer_rnc, legal_name, address, additional_information
          ) VALUES (
            ${tenantId}, ${input.slug}, ${input.issuer.rnc},
            ${input.issuer.legalName}, ${input.issuer.address},
            ${input.issuer.additionalInformation ?? null}
          )
        `;
      }

      const environmentExists = await transaction<{ exists: boolean }[]>`
        SELECT EXISTS (
          SELECT 1 FROM fiscal_tenant_environments
          WHERE tenant_id = ${tenantId} AND environment = ${input.environment}
        ) AS exists
      `;
      if (environmentExists[0]?.exists) {
        throw new FiscalTenantOnboardingError(
          "conflict",
          "Este ambiente fiscal ja esta cadastrado para a empresa",
          409,
        );
      }

      const encrypted = encryptTenantSecrets({
        p12Base64: input.certificate.p12Base64,
        certificatePassword: input.certificate.password,
        confirmationSecret: randomBytes(48).toString("base64url"),
        storageEncryptionKeyBase64: randomBytes(32).toString("base64"),
      }, tenantId, input.environment);

      await transaction`
        INSERT INTO fiscal_tenant_environments (
          tenant_id, environment, submission_enabled, certificate_fingerprint_sha256,
          certificate_valid_from, certificate_valid_to
        ) VALUES (
          ${tenantId}, ${input.environment}, ${input.submissionEnabled},
          ${certificate.fingerprint256.replaceAll(":", "").toLowerCase()},
          ${new Date(certificate.validFrom)}, ${new Date(certificate.validTo)}
        )
      `;
      await transaction`
        INSERT INTO fiscal_tenant_secrets (
          tenant_id, environment, secret_ciphertext, secret_iv, secret_auth_tag
        ) VALUES (
          ${tenantId}, ${input.environment}, ${encrypted.ciphertext},
          ${encrypted.iv}, ${encrypted.authTag}
        )
      `;

      for (const range of input.ranges) {
        await transaction`
          INSERT INTO dgii_ecf_sequences (
            id, tenant_id, environment, issuer_rnc, document_type, prefix,
            request_number, authorization_number, approved_on, start_number,
            next_number, end_number, expires_on, active
          ) VALUES (
            ${randomUUID()}, ${tenantId}, ${input.environment}, ${input.issuer.rnc},
            ${range.documentType}, ${range.prefix}, ${range.requestNumber ?? null},
            ${range.authorizationNumber}, ${range.approvedOn ?? null},
            ${range.startNumber}, ${range.nextNumber ?? range.startNumber},
            ${range.endNumber}, ${range.expiresOn ?? null}, true
          )
        `;
      }

      await transaction`
        INSERT INTO fiscal_api_keys (
          id, tenant_id, environment, name, token_prefix, token_hash, scopes, expires_at
        ) VALUES (
          ${apiKeyId}, ${tenantId}, ${input.environment}, ${input.apiKey.name},
          ${rawApiToken.slice(0, 18)}, ${hashFiscalApiToken(rawApiToken)},
          ${transaction.array(input.apiKey.scopes)},
          ${input.apiKey.expiresAt ? new Date(input.apiKey.expiresAt) : null}
        )
      `;

      return { tenantId };
    });

    return {
      tenant: {
        id: result.tenantId,
        slug: input.slug,
        rnc: input.issuer.rnc,
        legalName: input.issuer.legalName,
        environment: input.environment,
      },
      submissionEnabled: input.submissionEnabled,
      rangesRegistered: input.ranges.length,
      certificate: {
        fingerprintSha256: certificate.fingerprint256.replaceAll(":", "").toLowerCase(),
        validFrom: new Date(certificate.validFrom).toISOString(),
        validTo: new Date(certificate.validTo).toISOString(),
      },
      apiKey: {
        id: apiKeyId,
        name: input.apiKey.name,
        token: rawApiToken,
        scopes: input.apiKey.scopes,
        expiresAt: input.apiKey.expiresAt ?? null,
        returnedOnce: true,
      },
    };
  } catch (error: unknown) {
    if (error instanceof FiscalTenantOnboardingError) throw error;
    if (databaseConflict(error)) {
      throw new FiscalTenantOnboardingError(
        "conflict",
        "O cadastro conflita com uma empresa, chave ou faixa existente",
        409,
      );
    }
    throw error;
  }
}
