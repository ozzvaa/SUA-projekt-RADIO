import express, { type Express } from 'express';
import type Stripe from 'stripe';
import { webhookSecret } from '../config.js';
import { stripe, payments, events } from '../db.js';
import { HttpError, asyncRoute } from '../errors.js';
import { notifySource } from '../source.js';

export function registerWebhookRoutes(app: Express): void {
// Stripe requires the unmodified request bytes for signature verification.
app.post('/payments/webhook', express.raw({ type: 'application/json' }), asyncRoute(async (req, res) => {
  const secret = webhookSecret();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body as Buffer, req.header('stripe-signature') ?? '', secret);
  } catch { throw new HttpError(400, 'Invalid webhook signature'); }
  try {
    await events.insertOne({ id: event.id, receivedAt: new Date() });
  } catch (error) {
    if (typeof error === 'object' && error && 'code' in error && error.code === 11000) {
      res.json({ received: true }); return;
    }
    throw error;
  }
  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.payment_status === 'paid' && session.metadata?.paymentId) {
        const payment = await payments.findOneAndUpdate(
          { id: session.metadata.paymentId, sessionId: session.id, status: 'pending', amountCents: session.amount_total ?? -1, currency: session.currency as 'eur' },
          { $set: { status: 'paid', updatedAt: new Date(), notificationDelivered: false } },
          { returnDocument: 'after' },
        );
        if (payment) await notifySource(payment);
        else {
          const existing = await payments.findOne({ id: session.metadata.paymentId });
          if (existing?.status === 'creating') throw new Error('Checkout session is not stored yet');
        }
      }
    } else if (event.type === 'checkout.session.expired' || event.type === 'checkout.session.async_payment_failed') {
      const session = event.data.object as Stripe.Checkout.Session;
      await payments.updateOne({ sessionId: session.id, status: 'pending' }, { $set: { status: 'failed', updatedAt: new Date() } });
    }
  } catch (error) {
    await events.deleteOne({ id: event.id }); // Allow Stripe to retry if processing failed.
    throw error;
  }
  res.json({ received: true });
}));

}
