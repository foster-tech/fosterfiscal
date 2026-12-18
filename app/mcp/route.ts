import { NextRequest } from "next/server";
import { createMcpHandler } from "mcp-handler";
import { z } from "zod";

import { authorizeFiscalApi } from "@/lib/dgii/access";
import { EcfPreparationError } from "@/lib/dgii/ecf/prepare";
import { SubmissionServiceError } from "@/lib/dgii/ecf/submission-service";
import { StorageEncryptionConfigurationError } from "@/lib/dgii/ecf/storage-crypto";
import { PostgresInvoiceRepository } from "@/lib/invoices/repository";
import {
  createInvoiceDraft,
  getInvoiceDraft,
  InvoiceServiceError,
  refreshInvoiceStatus,
  retryInvoiceSubmission,
  transmitInvoiceDraft,
} from "@/lib/invoices/service";
import {
  currentFiscalContext,
  FiscalScopeError,
  runWithFiscalContext,
} from "@/lib/tenants/request-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const uuid = z.string().uuid().describe("ID UUID retornado ao criar o rascunho");
const date = z.string().regex(/^\d{2}-\d{2}-\d{4}$/).describe("Data no formato dd-MM-AAAA");
const decimal = z.string().regex(/^\d+(?:\.\d{1,4})?$/).describe("Numero decimal sem separador de milhar");

const draftSchema = z.object({
  idempotencyKey: z.string().min(8).max(200).regex(/^[\x21-\x7e]+$/)
    .describe("Chave ASCII estavel; reutilize a mesma chave ao repetir o mesmo pedido"),
  documentType: z.literal(31).default(31),
  issueDate: date.optional().describe("Omita para usar a data civil atual da Republica Dominicana"),
  document: z.object({
    incomeType: z.enum(["01", "02", "03", "04", "05", "06"]),
    paymentType: z.union([z.literal(1), z.literal(2)]).describe("1=contado, 2=credito"),
    paymentDueDate: date.optional(),
    amountsIncludeTax: z.boolean(),
  }),
  buyer: z.object({
    rnc: z.string().regex(/^(?:\d{9}|\d{11})$/),
    legalName: z.string().min(1).max(150),
    address: z.string().min(1).max(100).optional(),
    purchaseOrderNumber: z.string().min(1).max(20).optional(),
  }),
  items: z.array(z.object({
    name: z.string().min(1).max(80),
    description: z.string().min(1).max(1000).optional(),
    kind: z.union([z.literal(1), z.literal(2)]).describe("1=bem, 2=servico"),
    billingIndicator: z.union([
      z.literal(1),
      z.literal(2),
      z.literal(3),
      z.literal(4),
    ]).describe("1=18%, 2=16%, 3=0%, 4=isento"),
    quantity: decimal,
    unitPrice: decimal,
  })).min(1).max(1000),
});

function result(value: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }],
  };
}

function failure(error: unknown) {
  if (
    error instanceof InvoiceServiceError
    || error instanceof SubmissionServiceError
    || error instanceof EcfPreparationError
    || error instanceof StorageEncryptionConfigurationError
    || error instanceof FiscalScopeError
  ) {
    return {
      isError: true,
      content: [{ type: "text" as const, text: JSON.stringify({
        success: false,
        error: error.message,
        code: "code" in error ? error.code : error.name,
      }) }],
    };
  }
  return {
    isError: true,
    content: [{ type: "text" as const, text: JSON.stringify({
      success: false,
      error: "Falha interna no FosterFiscal",
    }) }],
  };
}

const mcpHandler = createMcpHandler((server) => {
  server.registerTool(
    "create_invoice_draft",
    {
      title: "Criar rascunho de fatura",
      description:
        "Cria e calcula um rascunho e-CF 31. Nao reserva e-NCF nem transmite a DGII. "
        + "Mostre os totais retornados e solicite confirmacao explicita antes de transmitir.",
      inputSchema: draftSchema,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ idempotencyKey, ...invoice }) => {
      try {
        const context = currentFiscalContext("invoices:create");
        const created = await createInvoiceDraft(
          invoice,
          idempotencyKey,
          context.config,
          new PostgresInvoiceRepository(context.tenantId),
        );
        return result({
          success: true,
          invoice: created,
          transmittedToDgii: false,
          nextAction: "Pergunte ao usuario se deseja transmitir para a DGII.",
        });
      } catch (error: unknown) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "get_invoice",
    {
      title: "Consultar fatura",
      description: "Consulta um rascunho ou fatura existente sem alterar seu estado.",
      inputSchema: z.object({ id: uuid }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: false,
      },
    },
    async ({ id }) => {
      try {
        const context = currentFiscalContext("invoices:read");
        return result({
          success: true,
          invoice: await getInvoiceDraft(
            id,
            context.config,
            new PostgresInvoiceRepository(context.tenantId),
          ),
        });
      } catch (error: unknown) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "transmit_invoice",
    {
      title: "Transmitir fatura para a DGII",
      description:
        "Acao fiscal consequente. Use somente depois que o usuario confirmar literalmente "
        + "TRANSMITIR PARA DGII. Reserva a sequencia, assina e transmite; repeticoes reutilizam "
        + "o registro existente. Um TrackID nao equivale a aceitacao fiscal.",
      inputSchema: z.object({
        id: uuid,
        confirmation: z.literal("TRANSMITIR PARA DGII"),
        confirmationToken: z.string().min(20)
          .describe("Token efemero retornado por create_invoice_draft"),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: true,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ id, confirmation, confirmationToken }) => {
      try {
        const context = currentFiscalContext("invoices:transmit");
        const config = context.config;
        const repository = new PostgresInvoiceRepository(context.tenantId);
        const existing = await getInvoiceDraft(id, config, repository);
        const invoice = existing.status === "authentication_failed" && existing.submissionId
          ? await retryInvoiceSubmission(id, config, repository)
          : await transmitInvoiceDraft(
              id,
              { confirmation, confirmationToken },
              config,
              repository,
            );
        return result({
          success: invoice.status !== "rejected" && invoice.status !== "authentication_failed",
          invoice,
          warning: "TrackID ou recepcao HTTP nao equivale a aceitacao fiscal; consulte o status.",
        });
      } catch (error: unknown) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    "get_invoice_status",
    {
      title: "Consultar estado fiscal na DGII",
      description:
        "Atualiza o estado oficial da fatura. Somente accepted ou accepted_conditional "
        + "confirmam aceitacao fiscal.",
      inputSchema: z.object({ id: uuid }),
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ id }) => {
      try {
        const context = currentFiscalContext("invoices:status");
        const invoice = await refreshInvoiceStatus(
          id,
          context.config,
          new PostgresInvoiceRepository(context.tenantId),
        );
        return result({
          success: true,
          invoice,
          fiscallyAccepted:
            invoice.status === "accepted" || invoice.status === "accepted_conditional",
        });
      } catch (error: unknown) {
        return failure(error);
      }
    },
  );
}, {
  serverInfo: { name: "fosterfiscal", version: "1.0.0" },
  instructions:
    "Crie primeiro um rascunho e mostre comprador, itens e totais. Nunca chame transmit_invoice "
    + "sem confirmacao literal do usuario. Preserve a Idempotency-Key. Depois de transmitir, "
    + "consulte get_invoice_status; TrackID nao significa aceitacao fiscal.",
  telemetry: false,
});

async function authorizedHandler(request: NextRequest): Promise<Response> {
  const access = await authorizeFiscalApi(request);
  if (!access.authorized) return access.response;
  return runWithFiscalContext(access.context, () => mcpHandler(request));
}

export { authorizedHandler as GET, authorizedHandler as POST };
