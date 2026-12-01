import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import express, { type Request, type Response } from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { config } from './config.js';
import { mongo, payments, connectDatabase } from './db.js';
import { HttpError } from './errors.js';
import { notifySource } from './source.js';
import { registerPaymentRoutes } from './routes/payments.js';
import { registerWebhookRoutes } from './routes/webhook.js';

const app = express();
const openapiText = readFileSync(join(__dirname, '..', 'openapi.yaml'), 'utf8');
app.get('/openapi.yaml', (_req, res) => { res.type('yaml').send(openapiText); });
app.use('/docs', swaggerUi.serve, swaggerUi.setup(YAML.parse(openapiText)));
app.get('/health', (_req, res) => { res.json({ status: 'ok' }); });
function frontendReturnUrl(result: 'success' | 'cancel', paymentId: unknown): string {
  const url = new URL(`http://localhost:${process.env.FRONTEND_PORT || '8080'}/`);
  url.searchParams.set('checkout', result);
  if (typeof paymentId === 'string') url.searchParams.set('paymentId', paymentId);
  return url.toString();
}

app.get('/payments/success', (req, res) => {
  res.redirect(303, frontendReturnUrl('success', req.query.paymentId));
});
app.get('/payments/cancel', (req, res) => {
  res.redirect(303, frontendReturnUrl('cancel', req.query.paymentId));
});

registerWebhookRoutes(app); // Must precede JSON parsing to verify Stripe's raw signature.
app.use(express.json({ limit: '32kb' }));
registerPaymentRoutes(app);

app.use((error: unknown, _req: Request, res: Response, _next: (error?: unknown) => void) => {
  if (error instanceof HttpError) { res.status(error.status).json({ message: error.message }); return; }
  console.error(error);
  res.status(500).json({ message: 'Internal server error' });
});

async function main() {
  await connectDatabase();
  // Retry publishing when a source service was temporarily unavailable.
  const retry = setInterval(() => {
    void payments.find({ status: 'paid', notificationDelivered: { $ne: true } }).limit(50).toArray()
      .then(items => Promise.all(items.map(notifySource))).catch(console.error);
  }, 10000);
  retry.unref();
  app.listen(config.port, '0.0.0.0', () => console.log(`Payments listening on ${config.port}`));
}
void main().catch(error => { console.error(error); process.exitCode = 1; void mongo.close(); });
