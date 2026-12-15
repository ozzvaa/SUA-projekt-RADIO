import { AsyncLocalStorage } from 'node:async_hooks';

export const CORRELATION_HEADER = 'X-Correlation-ID';

export const correlationContext = new AsyncLocalStorage<string>();

export function correlationHeaders(): Record<string, string> {
  const correlationId = correlationContext.getStore();
  return correlationId ? { [CORRELATION_HEADER]: correlationId } : {};
}
