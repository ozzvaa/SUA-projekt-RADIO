# SUA project — Radiopostaje

Group: _RADIOlogNIKI_

## Services and documentation

Docker Compose starts users, ads, weather, notifications, and payments with their own databases. The users Swagger UI is accessible at <http://localhost:9001/docs>.

- **Users API (correct, live FastAPI documentation):** <http://localhost:9001/docs>
- **Weather API (NestJS + PostgreSQL, live Swagger):** <http://localhost:9003/docs> — spec at <http://localhost:9003/openapi.yaml>
- **Notifications API (NestJS + PostgreSQL, live Swagger):** <http://localhost:9004/docs> — spec at <http://localhost:9004/openapi.yaml>
- **Payments API (Express + MongoDB, live Swagger):** <http://localhost:9005/docs> — spec at <http://localhost:9005/openapi.yaml>

## Setup

### Prerequisites

- Docker with the Docker Compose plugin
- Free host ports `8081`, `9001`–`9005` for Swagger and APIs, and `7001`–`7005` for their databases (or adjust the values in `.env`).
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

MongoDB is published on `localhost:7001`; the users API connects to it through the Compose network. The named `users_mongo_data` volume keeps database contents between container restarts.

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

## Test payments locally

Payments uses Stripe **test mode**. It needs an account's test secret key and a webhook signing secret; the example values in `.env.example` intentionally cannot start the payments container. Keep `.env` private and never commit real keys. No frontend is needed for this test.

1. From the repository root, copy `.env.example` to `.env` if you have not already. If `.env` exists, add the new `PAYMENTS_*`, `STRIPE_*` and `CHECKOUT_*` entries from `.env.example` without overwriting your existing JWT key. Generate a separate random `PAYMENTS_INTERNAL_KEY` (at least 32 random bytes). For example in PowerShell:

   ```powershell
   $bytes = New-Object byte[] 32
   [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
   [Convert]::ToBase64String($bytes)
   ```

2. Put the Stripe **test secret key** (`sk_test_...`) in `STRIPE_SECRET_KEY`. Install the Stripe CLI, authenticate with `stripe login`, and start its forwarding process in a second terminal on your computer:

   ```sh
   stripe listen --forward-to localhost:9005/payments/webhook
   ```

   Copy the CLI's `whsec_...` signing secret into `STRIPE_WEBHOOK_SECRET` in `.env`. Keep that terminal open while testing. The CLI secret is for this listener; a configured Dashboard endpoint has its own signing secret.

3. Start or rebuild from the repository root:

   ```sh
   docker network create sua-services-network
   docker compose up --build -d
   docker compose ps
   ```

   If the network already exists, continue. For errors use `docker compose logs -f payments-api ads-api`.

4. Open <http://localhost:9001/docs>. Register a user with role `user` and log in. Copy `access_token`. Open <http://localhost:9002/docs>, click **Authorize**, paste the token, then use `POST /ads/create`. Set `cost_class_id` to `cost_short`, `cost_medium`, or `cost_long`; obtain possible tags with `GET /ads/tags`.

5. Call `POST /ads/submit/{ad_id}` using the created ad ID and the same token. The response contains `paymentId` and `checkoutUrl`. Open `checkoutUrl` in a browser and use a Stripe test card (for example `4242 4242 4242 4242`, any future expiry and CVC). The local success page is only a redirect notice; the payment is confirmed by the signed webhook.

6. Use `GET /payments/{id}` in <http://localhost:9005/docs> with your token to inspect the status. Once `paid`, `GET /ads/{ad_id}` should show `published`. If the CLI is stopped, webhook confirmation cannot arrive; start the listener again and retry the test with a fresh ad.

Payments stores amounts as integer cents in EUR. Ads supplies the authoritative price through its protected quote endpoint. The current `obituaries` folder has only an OpenAPI outline: its team must implement the same quote and confirm contract before obituary checkout works. The API gateway and frontend are not yet implemented; use each service's published port for now.

The source-service contract for obituaries mirrors ads: `GET /obituaries/internal/{id}/payment/quote` responds with `sourceId`, `ownerId`, `status` (`draft` or `pending`), `amountCents` (positive integer), `currency` (`eur`); `POST /obituaries/internal/{id}/payment/confirm` receives `paymentId`, `sourceId`, `amountCents`, `currency` and verifies the paid record through `GET /internal/payments/{paymentId}` on payments. All internal calls require `X-Service-Key: <PAYMENTS_INTERNAL_KEY>`. Confirmation must be idempotent and publish only its matching draft. Ads implements this contract already.
