import { randomUUID } from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { config } from '../config.js';
import { stripe, payments } from '../db.js';
import { HttpError, asyncRoute } from '../errors.js';
import { internalAuth, userAuth } from '../auth.js';
import { quote } from '../source.js';
import type { Payment } from '../types.js';

export function registerPaymentRoutes(app: Express): void {
async function createOrReusePayment(req: Request): Promise<{ payment: Payment; created: boolean }> {
  const { userId } = await userAuth(req);
  const { source, sourceId } = req.body ?? {};
  if ((source !== 'ad' && source !== 'obituary') || typeof sourceId !== 'string' || !sourceId.trim()) throw new HttpError(400, 'Valid source and sourceId required');
  const current = await quote(source, sourceId);
  if (current.sourceId !== sourceId || current.ownerId !== userId || !['draft', 'pending'].includes(current.status)) throw new HttpError(403, 'Draft is not payable by this user');
  if (!Number.isSafeInteger(current.amountCents) || current.amountCents <= 0 || current.currency !== 'eur') throw new HttpError(502, 'Invalid source price');
  const now = new Date();
  const record: Payment = { id: randomUUID(), source, sourceId, userId, amountCents: current.amountCents, currency: 'eur', status: 'draft', checkoutAttempt: 0, createdAt: now, updatedAt: now };
  let result: Payment | null;
  try {
    result = await payments.findOneAndUpdate(
      { source, sourceId }, { $setOnInsert: record }, { upsert: true, returnDocument: 'after' },
    );
  } catch (error) {
    if (typeof error !== 'object' || !error || !('code' in error) || error.code !== 11000) throw error;
    result = await payments.findOne({ source, sourceId });
  }
  if (!result) throw new HttpError(500, 'Could not create payment');
  if (result.userId !== userId || result.amountCents !== current.amountCents) throw new HttpError(409, 'Existing payment has different owner or price');
  return { payment: result, created: result.id === record.id };
}
// The browser may prepare a draft. Ownership and price are checked with the source service.
app.post('/payments/prepare', asyncRoute(async (req, res) => {
  const { payment, created } = await createOrReusePayment(req);
  if (payment.status !== 'canceled') {
    res.status(created ? 201 : 200).json(publicPayment(payment));
    return;
  }
  // Keep the payment ID and checkoutAttempt, but discard the expired Stripe session.
  const revived = await payments.findOneAndUpdate(
    { id: payment.id, userId: payment.userId, status: 'canceled' },
    { $set: { status: 'draft', updatedAt: new Date() }, $unset: { sessionId: '', checkoutUrl: '' } },
    { returnDocument: 'after' },
  );
  const current = revived ?? await payments.findOne({ id: payment.id, userId: payment.userId });
  if (!current) throw new HttpError(409, 'Payment state changed');
  res.json(publicPayment(current));
}));
// Source services keep using the service-key-protected route before starting Checkout.
app.post('/payments', asyncRoute(async (req, res) => {
  internalAuth(req);
  const { payment, created } = await createOrReusePayment(req);
  res.status(created ? 201 : 200).json(publicPayment(payment));
}));

function publicPayment(payment: Payment) {
  const { _id, notificationDelivered, ...safe } = payment as Payment & { _id?: unknown };
  return safe;
}
async function ownPayment(req: Request): Promise<Payment> {
  const { userId } = await userAuth(req);
  const payment = await payments.findOne({ id: String(req.params.id), userId });
  if (!payment) throw new HttpError(404, 'Payment not found');
  return payment;
}
app.get('/payments', asyncRoute(async (req, res) => {
  const { userId } = await userAuth(req);
  const items = await payments.find({ userId }).sort({ createdAt: -1 }).limit(100).toArray();
  res.json(items.map(publicPayment));
}));
app.get('/payments/:id', asyncRoute(async (req, res) => { res.json(publicPayment(await ownPayment(req))); }));

app.put('/payments/:id/billing-details', asyncRoute(async (req, res) => {
  const payment = await ownPayment(req);
  const { name, address } = req.body ?? {};
  if (typeof name !== 'string' || !name.trim() || name.length > 150 || typeof address !== 'string' || !address.trim() || address.length > 500) throw new HttpError(400, 'Valid name and address required');
  const updated = await payments.findOneAndUpdate({ id: payment.id, status: 'draft' }, { $set: { billingDetails: { name: name.trim(), address: address.trim() }, updatedAt: new Date() } }, { returnDocument: 'after' });
  if (!updated) throw new HttpError(409, 'Payment is no longer a draft');
  res.json(publicPayment(updated));
}));
app.put('/payments/:id/receipt-email', asyncRoute(async (req, res) => {
  const payment = await ownPayment(req);
  const { email } = req.body ?? {};
  if (typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Valid email required');
  const updated = await payments.findOneAndUpdate({ id: payment.id, status: 'draft' }, { $set: { receiptEmail: email, updatedAt: new Date() } }, { returnDocument: 'after' });
  if (!updated) throw new HttpError(409, 'Payment is no longer a draft');
  res.json(publicPayment(updated));
}));

app.post('/payments/:id/checkout', asyncRoute(async (req, res) => {
  const payment = await ownPayment(req);
  if (payment.status === 'paid') throw new HttpError(409, 'Already paid');
  if (payment.status === 'pending' && payment.checkoutUrl) { res.json({ paymentId: payment.id, checkoutUrl: payment.checkoutUrl }); return; }
  const current = await quote(payment.source, payment.sourceId);
  if (current.ownerId !== payment.userId || current.sourceId !== payment.sourceId || !['draft', 'pending'].includes(current.status) || current.amountCents !== payment.amountCents || current.currency !== payment.currency) throw new HttpError(409, 'Source draft or price changed');
  let claimed = await payments.findOneAndUpdate(
    { id: payment.id, status: { $in: ['draft', 'failed', 'canceled'] } },
    { $set: { status: 'creating', updatedAt: new Date() }, $inc: { checkoutAttempt: 1 } },
    { returnDocument: 'after' },
  );
  // A previous provider request might have succeeded before its result reached MongoDB.
  // Resume with the SAME provider idempotency key instead of creating a second session.
  if (!claimed) claimed = await payments.findOneAndUpdate(
    { id: payment.id, status: 'creating', updatedAt: { $lt: new Date(Date.now() - 15000) } },
    { $set: { updatedAt: new Date() } }, { returnDocument: 'after' },
  );
  if (!claimed) throw new HttpError(409, 'Checkout is already in progress');
  const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price_data: { currency: 'eur', unit_amount: claimed.amountCents, product_data: { name: `${claimed.source} ${claimed.sourceId}` } }, quantity: 1 }],
      success_url: `${config.successUrl}${config.successUrl.includes('?') ? '&' : '?'}paymentId=${encodeURIComponent(claimed.id)}`,
      cancel_url: `${config.cancelUrl}${config.cancelUrl.includes('?') ? '&' : '?'}paymentId=${encodeURIComponent(claimed.id)}`,
      client_reference_id: claimed.id,
      metadata: { paymentId: claimed.id, source: claimed.source, sourceId: claimed.sourceId },
      ...(claimed.receiptEmail ? { customer_email: claimed.receiptEmail } : {}),
  }, { idempotencyKey: `payment-${claimed.id}-attempt-${claimed.checkoutAttempt}` });
  const stored = await payments.updateOne({ id: claimed.id, status: 'creating' }, { $set: { status: 'pending', sessionId: session.id, checkoutUrl: session.url ?? undefined, updatedAt: new Date() } });
  if (!stored.modifiedCount) throw new HttpError(409, 'Checkout state changed; refresh the payment');
  res.json({ paymentId: claimed.id, checkoutUrl: session.url });
}));

app.delete('/payments/:id/checkout', asyncRoute(async (req, res) => {
  const payment = await ownPayment(req);
  if (payment.status !== 'pending' || !payment.sessionId) throw new HttpError(409, 'No open checkout session');
  try { await stripe.checkout.sessions.expire(payment.sessionId); }
  catch { throw new HttpError(409, 'Checkout session cannot be expired; refresh payment status'); }
  await payments.updateOne({ id: payment.id, status: 'pending' }, { $set: { status: 'canceled', updatedAt: new Date() } });
  res.status(204).end();
}));
app.delete('/payments/:id', asyncRoute(async (req, res) => {
  const payment = await ownPayment(req);
  const result = await payments.updateOne({ id: payment.id, status: 'draft' }, { $set: { status: 'canceled', updatedAt: new Date() } });
  if (!result.modifiedCount) throw new HttpError(409, 'Only drafts can be canceled');
  res.status(204).end();
}));

// Used by source services to recover a notification without trusting a browser redirect.
app.get('/internal/payments/:id', asyncRoute(async (req, res) => {
  internalAuth(req);
  const payment = await payments.findOne({ id: String(req.params.id) });
  if (!payment) throw new HttpError(404, 'Payment not found');
  res.json({ id: payment.id, source: payment.source, sourceId: payment.sourceId, userId: payment.userId, amountCents: payment.amountCents, currency: payment.currency, status: payment.status });
}));

}
