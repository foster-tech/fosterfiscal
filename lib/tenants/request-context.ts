import { AsyncLocalStorage } from "node:async_hooks";

import type { FiscalScope } from "./constants";
import { hasFiscalScope, type FiscalRequestContext } from "./types";

const storage = new AsyncLocalStorage<FiscalRequestContext>();

export class FiscalScopeError extends Error {
  constructor(public readonly scope: FiscalScope) {
    super(`O token nao possui a permissao ${scope}`);
    this.name = "FiscalScopeError";
  }
}

export function runWithFiscalContext<T>(
  context: FiscalRequestContext,
  callback: () => T,
): T {
  return storage.run(context, callback);
}

export function currentFiscalContext(scope?: FiscalScope): FiscalRequestContext {
  const context = storage.getStore();
  if (!context) throw new Error("Contexto fiscal da requisicao ausente");
  if (scope && !hasFiscalScope(context, scope)) throw new FiscalScopeError(scope);
  return context;
}
