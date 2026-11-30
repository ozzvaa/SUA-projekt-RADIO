import { MongoClient, type Collection } from 'mongodb';
import Stripe from 'stripe';
import { config } from './config.js';
import type { Payment } from './types.js';

export const stripe = new Stripe(config.stripeKey);
export const mongo = new MongoClient(config.mongo, { maxPoolSize: 10 });
export let payments: Collection<Payment>;
export let events: Collection<{ id: string; receivedAt: Date }>;

export async function connectDatabase(): Promise<void> {
  await mongo.connect();
  const db = mongo.db();
  payments = db.collection<Payment>('payments');
  events = db.collection('webhook_events');
  await Promise.all([
    payments.createIndex({ id: 1 }, { unique: true }),
    payments.createIndex({ source: 1, sourceId: 1 }, { unique: true }),
    payments.createIndex({ userId: 1, createdAt: -1 }),
    events.createIndex({ id: 1 }, { unique: true }),
  ]);
}
