# Obituaries service

FastAPI service for creating, paying for, and publishing funeral announcements. It has a dedicated MongoDB database and follows the project bearer-token authentication pattern by validating tokens through the Users service.

## Obituary model

The public resource contains `id`, `deceased_name`, `description`, `funeral_location`, `funeral_at`, `status`, `created_at`, and `updated_at`. `funeral_at` must include a timezone. The owner and integration IDs remain internal.

Statuses are `draft`, `pending`, `paid`, `published`, and `cancelled`.

## API

Interactive Swagger UI is at `/docs`; FastAPI serves the live OpenAPI JSON at `/openapi.json`. The project Swagger UI also loads `openapi.yaml`.

All public routes require `Authorization: Bearer <user-token>`.

- `GET /obituaries`: users see their own requests; stations see published obituaries. Users may filter their requests by status.
- `GET /obituaries/{obituary_id}`: owner sees their own obituary; stations see published obituaries.
- `POST /obituaries`: a user creates a draft.
- `POST /obituaries/{obituary_id}/submit`: creates/reuses a Payments record and returns its Stripe Checkout URL.
- `POST /obituaries/{obituary_id}/publish`: after Payments confirms the charge, the owner sends the obituary to Notifications. The resulting notification type is `obituaries`.
- `PUT /obituaries/{obituary_id}`: edit an unpaid draft.
- `PUT /obituaries/{obituary_id}/cancel`: cancel a draft or pending request and its unpaid payment session.
- `DELETE /obituaries/{obituary_id}`: permanently delete only a draft that was never submitted.
- `DELETE /obituaries/{obituary_id}/payment`: cancel a pending checkout while retaining the obituary as a draft.

Payments calls two internal routes using `X-Service-Key`:

- `GET /obituaries/internal/{obituary_id}/payment/quote`
- `POST /obituaries/internal/{obituary_id}/payment/confirm`

The quote uses `OBITUARY_PRICE_CENTS` (default `2000`, or €20.00) and currency `eur`. Change the environment setting to configure the price. Obituaries verifies the paid record against Payments before changing the status to `paid`.

## Notification behavior

The Notifications contract accepts `POST /notifications` with a user bearer token and stores the notification for station accounts to fetch. The Payments webhook calls Obituaries with the service key, but it does not have the owner's bearer token. Obituaries therefore does not store a user's token: after payment is confirmed, the owner calls `/publish` with their bearer token, which creates the notification and makes the obituary visible in station GET routes. If Notifications is unavailable, the obituary stays `paid` and the owner may retry `/publish`.

## Docker

The container listens on port `8000`; Compose publishes the API and Swagger on `9007` and the dedicated MongoDB on `7007`. Traffic already uses `9006` and `7006`, so Obituaries uses the next free pair to avoid changing another service. Service-to-service traffic uses port `8000`.

Required integrations: `USERS_API_URL`, `PAYMENTS_API_URL`, `NOTIFICATIONS_API_URL`, and `PAYMENTS_INTERNAL_KEY`.
