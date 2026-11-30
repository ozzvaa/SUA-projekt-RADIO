import { config } from './config.js';
import { payments } from './db.js';
import { HttpError } from './errors.js';
import type { Payment, Quote, Source } from './types.js';

function sourceUrl(source: Source): string {
  if (source === 'ad') return config.ads;
  if (!config.obituaries) throw new HttpError(503, 'Obituaries service is not configured');
  return config.obituaries;
}
const sourcePath = (source: Source, sourceId: string) =>
  `${source === 'ad' ? 'ads' : 'obituaries'}/internal/${encodeURIComponent(sourceId)}/payment`;

export async function quote(source: Source, sourceId: string): Promise<Quote> {
  let response: globalThis.Response;
  try {
    response = await fetch(`${sourceUrl(source)}/${sourcePath(source, sourceId)}/quote`, {
      headers: { 'X-Service-Key': config.internalKey }, signal: AbortSignal.timeout(5000),
    });
  } catch { throw new HttpError(503, 'Source service unavailable'); }
  if (response.status === 404) throw new HttpError(404, 'Source draft not found');
  if (!response.ok) throw new HttpError(502, 'Source quote unavailable');
  return response.json() as Promise<Quote>;
}

export async function notifySource(payment: Payment): Promise<void> {
  if (payment.status !== 'paid') return;
  let response: globalThis.Response;
  try {
    response = await fetch(`${sourceUrl(payment.source)}/${sourcePath(payment.source, payment.sourceId)}/confirm`, {
      method: 'POST',
      headers: { 'X-Service-Key': config.internalKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ paymentId: payment.id, sourceId: payment.sourceId, amountCents: payment.amountCents, currency: payment.currency }),
      signal: AbortSignal.timeout(5000),
    });
  } catch { return; }
  if (response.ok) await payments.updateOne({ id: payment.id, status: 'paid' }, { $set: { notificationDelivered: true } });
}

