# SUA project — Radiopostaje

Group: _RADIOlogNIKI_

## Services and documentation

Docker Compose starts the users, ads, weather, notifications, payments, traffic, and obituaries services. Each service has its own database where applicable and publishes interactive API documentation.

- **Users API (correct, live FastAPI documentation):** <http://localhost:9001/docs>
- **Advertisements API (FastAPI + MongoDB):** <http://localhost:9002/docs> — database `localhost:7002`
- **Weather API (NestJS + PostgreSQL, live Swagger):** <http://localhost:9003/docs> — spec at <http://localhost:9003/openapi.yaml>
- **Notifications API (NestJS + PostgreSQL, live Swagger):** <http://localhost:9004/docs> — spec at <http://localhost:9004/openapi.yaml>
- **Payments API (Express + MongoDB, live Swagger):** <http://localhost:9005/docs> — spec at <http://localhost:9005/openapi.yaml>
- **Traffic API (FastAPI + MongoDB):** <http://localhost:9006/docs> — database `localhost:7006`; manages incidents, congestion and road closures, and periodically syncs events from the PROMET.si RSS feed. Newly imported events classified as incidents can create a notification through the Notifications API.
- **Obituaries API (FastAPI + MongoDB):** <http://localhost:9007/docs> — database `localhost:7007`; users create and manage funeral announcements, submit them to Payments for checkout, and publish them to Notifications after payment confirmation.

Service-to-service calls use the internal Docker network on port `8000`. The separate Swagger UI overview is at <http://localhost:8081>.

## Setup

### Prerequisites

- Docker with the Docker Compose plugin
- Free host ports `8081`, `9001`–`9007` for Swagger and APIs, and `7001`–`7007` for databases (or adjust the values in `.env`).
- Services should take ports from `9000` upwards, and databases from `7000` upwards.

### Start the project

1. Create your local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

2. Open `.env` and replace `JWT_SECRET_KEY` with a long, private value. Configure the required payments and Stripe test settings as described below. Keep `.env` local; it is ignored by Git.

3. Create the Docker network expected by Compose (only needed once):

   ```sh
   docker network create sua-services-network
   ```

   If Docker reports that the network already exists, continue to the next step.

4. Build and start the services from the project root:

   ```sh
   docker compose up --build
   ```

   To run them in the background, add `-d`: `docker compose up --build -d`.

5. Open the documentation:
   - Users FastAPI docs: <http://localhost:9001/docs>
   - API specification overview: <http://localhost:8081>

MongoDB databases are published on their respective `700x` ports; each service connects to its database through the Compose network. Named volumes keep database contents between container restarts.

### Stop the project

```sh
docker compose down
```

This stops and removes the containers while preserving the MongoDB volume. To also delete the stored database, run `docker compose down --volumes`.

### Configuration

The `.env.example` file lists the available settings:

| Variable                                              | Default                                                | Purpose                                                              |
| ----------------------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------- |
| `SWAGGER_PORT`                                        | `8081`                                                 | Host port for Swagger UI                                             |
| `USERS_API_PORT`                                      | `9001`                                                 | Host port for the users FastAPI service                              |
| `USERS_DATABASE_PORT`                                 | `7001`                                                 | Host port for MongoDB                                                |
| `USERS_DATABASE_URL`                                  | `mongodb://users-db:27017/users_db`                    | MongoDB URL used by the users service inside Docker                  |
| `JWT_SECRET_KEY`                                      | Set in `.env.example` for development                  | Secret used to sign users-service JWTs; replace it in `.env`         |
| `HASH_ALG`                                            | `HS256`                                                | JWT signing algorithm                                                |
| `WEATHER_API_PORT`                                    | `9003`                                                 | Host port for the weather service                                    |
| `WEATHER_DATABASE_PORT`                               | `7003`                                                 | Host port for the weather PostgreSQL database                        |
| `WEATHER_DATABASE_USER` / `_PASSWORD` / `_NAME`       | `weather` / `weather` / `weather_db`                   | PostgreSQL credentials                                               |
| `NOTIFICATIONS_API_PORT`                              | `9004`                                                 | Host port for the notifications service                              |
| `NOTIFICATIONS_DATABASE_PORT`                         | `7004`                                                 | Host port for the notifications PostgreSQL database                  |
| `NOTIFICATIONS_DATABASE_USER` / `_PASSWORD` / `_NAME` | `notifications` / `notifications` / `notifications_db` | PostgreSQL credentials                                               |
| `USERS_API_URL`                                       | `http://users-api:8000`                                | Where the weather and notifications services reach the users service |
| `TRAFFIC_API_PORT`                                    | `9006`                                                 | Host port for the Traffic API and its Swagger UI                     |
| `TRAFFIC_DATABASE_PORT`                               | `7006`                                                 | Host port for Traffic MongoDB                                         |
| `TRAFFIC_SYNC_INTERVAL_SECONDS`                       | `60`                                                   | Interval for syncing traffic events from the provider                 |
| `TRAFFIC_PROVIDER_URL`                                | `https://www.promet.si/dc/b2b.dogodki.rss`             | Upstream feed URL for traffic events                                  |
| `OBITUARIES_API_PORT`                                 | `9007`                                                 | Host port for the Obituaries API and its Swagger UI                   |
| `OBITUARIES_DATABASE_PORT`                            | `7007`                                                 | Host port for Obituaries MongoDB                                      |
| `OBITUARIES_DATABASE_URL`                             | `mongodb://obituaries-db:27017/obituaries_db`           | MongoDB URL used by Obituaries inside Docker                          |
| `OBITUARY_PRICE_CENTS`                                | `2000`                                                 | Obituary price in euro cents (default €20.00)                         |
| `PAYMENTS_API_URL`                                    | `http://payments-api:8000`                             | Internal Payments API address                                         |
| `NOTIFICATIONS_API_URL`                               | `http://notifications-api:8000`                        | Internal Notifications API address                                    |

## Test payments locally

Payments uses Stripe **test mode**. Configure your test secret key in `.env`; Compose starts the Stripe CLI listener and shares its current webhook signing secret with payments automatically. Keep `.env` private and never commit real keys. No frontend is needed for this test.

1. From the repository root, copy `.env.example` to `.env` if you have not already. If `.env` exists, add the new `PAYMENTS_*`, `STRIPE_*` and `CHECKOUT_*` entries from `.env.example` without overwriting your existing JWT key. Generate a separate random `PAYMENTS_INTERNAL_KEY` (at least 32 random bytes). For example in PowerShell:

   ```powershell
   $bytes = New-Object byte[] 32
   [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
   [Convert]::ToBase64String($bytes)
   ```

2. Put the Stripe **test secret key** (`sk_test_...`) in `STRIPE_SECRET_KEY`. Compose starts the Stripe CLI container using this key; no local `stripe login`, second terminal, or `STRIPE_WEBHOOK_SECRET` entry is needed. You can remove a previous `STRIPE_WEBHOOK_SECRET` entry from your local `.env`.

3. Start or rebuild from the repository root:

   ```sh
   docker network create sua-services-network
   docker compose up --build -d
   docker compose ps
   ```

   If the network already exists, continue. Check `docker compose logs stripe-cli` for `Stripe webhook listener ready` before testing. For errors use `docker compose logs --tail=100 stripe-cli payments-api ads-api`.

4. Open <http://localhost:9001/docs>. Register or log in with role `user` or `station` and copy `access_token`. Open <http://localhost:9002/docs>, click **Authorize**, paste the token, then use `POST /ads/create`. Set `cost_class_id` to `cost_short`, `cost_medium`, or `cost_long`; obtain possible tags with `GET /ads/tags`.

5. Call `POST /ads/submit/{ad_id}` using the created ad ID and the same token. The response contains `paymentId` and `checkoutUrl`. Open `checkoutUrl` in a browser and use a Stripe test card (for example `4242 4242 4242 4242`, any future expiry and CVC). The local success page is only a redirect notice; the payment is confirmed by the signed webhook.

6. Use `GET /payments/{id}` in <http://localhost:9005/docs> with your token to inspect the status. Once `paid`, `GET /ads/{ad_id}` should show `published`. If the listener is not ready, inspect `docker compose logs stripe-cli`; Compose restarts it automatically when it exits.

Payments stores amounts as integer cents in EUR. Ads and Obituaries supply authoritative prices through protected quote endpoints. For an obituary, the user creates a draft with `POST /obituaries`, submits it using `POST /obituaries/{id}/submit`, and completes Stripe Checkout. After the verified payment callback changes its status to `paid`, the owner calls `POST /obituaries/{id}/publish` with their bearer token; this sends the `obituaries` notification and makes the announcement visible to station accounts. The default price is €20.00 and can be changed with `OBITUARY_PRICE_CENTS`. The API gateway and frontend are not yet implemented; use each service's published port for now.

The source-service contract for obituaries mirrors ads: `GET /obituaries/internal/{id}/payment/quote` responds with `sourceId`, `ownerId`, `status` (`draft` or `pending`), `amountCents` (positive integer), `currency` (`eur`); `POST /obituaries/internal/{id}/payment/confirm` receives `paymentId`, `sourceId`, `amountCents`, `currency` and verifies the paid record through `GET /internal/payments/{paymentId}` on payments. All internal calls require `X-Service-Key: <PAYMENTS_INTERNAL_KEY>`. Confirmation is idempotent and marks only its matching obituary as paid. Both Ads and Obituaries implement this contract.
