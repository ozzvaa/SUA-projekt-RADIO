import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { HttpError } from './errors.js';

const required = (name: string): string => {
  const value = process.env[name];
  if (!value || value.includes('replace_me') || value.startsWith('replace-with-')) {
    throw new Error(`${name} must be configured`);
  }
  return value;
};
export const config = {
  port: Number(process.env.PORT ?? 8000),
  mongo: required('PAYMENTS_DATABASE_URL'),
  users: required('USERS_API_URL'),
  ads: required('ADS_API_URL'),
  obituaries: process.env.OBITUARIES_API_URL,
  internalKey: required('PAYMENTS_INTERNAL_KEY'),
  stripeKey: required('STRIPE_SECRET_KEY'),
  webhookSecretFile: process.env.STRIPE_WEBHOOK_SECRET_FILE,
  successUrl: required('CHECKOUT_SUCCESS_URL'),
  cancelUrl: required('CHECKOUT_CANCEL_URL'),
};

export function webhookSecret(): string {
  if (config.webhookSecretFile) {
    try {
      const secret = readFileSync(config.webhookSecretFile, 'utf8').trim();
      if (/^whsec_[A-Za-z0-9_-]+$/.test(secret)) return secret;
    } catch { /* The listener has not published its signing secret yet. */ }
    throw new HttpError(503, 'Stripe webhook listener is not ready');
  }
  return required('STRIPE_WEBHOOK_SECRET');
}
