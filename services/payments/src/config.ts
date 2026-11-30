import 'dotenv/config';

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
  webhookSecret: required('STRIPE_WEBHOOK_SECRET'),
  successUrl: required('CHECKOUT_SUCCESS_URL'),
  cancelUrl: required('CHECKOUT_CANCEL_URL'),
};
