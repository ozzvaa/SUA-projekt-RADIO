# Traffic service

## Event model

Each event exposes only these fields:

- `id`
- `type`: `INCIDENT`, `CONGESTION`, or `ROAD_CLOSURE`
- `location`
- `description`
- `status`: `ACTIVE`, `PLANNED`, `RESOLVED`, or `CANCELLED`

## API

All traffic routes require `Authorization: Bearer <user-token>`. The service validates the token by calling `POST /users/authenticate` on the users service.

- `GET /traffic/events` lists events and supports `type`, `status`, and `area` filters.
- `GET /traffic/events/{event_id}` reads one event.
- `POST /traffic/events` creates a manual event.
- `POST /traffic/events/sync` immediately imports current events from the public provider. A background sync also runs automatically.
- `PUT /traffic/events/{event_id}` updates type, location, or description.
- `PUT /traffic/events/{event_id}/status` changes status.
- `DELETE /traffic/events/{event_id}` deletes one event.
- `DELETE /traffic/events?status=RESOLVED` deletes all events with the selected status.

OpenAPI is available at `/openapi.json`; Swagger UI is available at `/docs`.

## Provider mapping

The provider is the PROMET.si Atom/RSS event feed `https://www.promet.si/dc/b2b.dogodki.rss`. THe URL is defined with `TRAFFIC_PROVIDER_URL`. The feed entries contain `id`, `title`, `updated`, `summary`, and `category`; the service stores `id` internally, derives `location` from the title, uses the summary as the description, and classifies event types from category/title/summary wording. PROMET.si documentation lists the current-events RSS among the resources that may be available free and without registration; actual access depends on current provider permissions. Retain attribution to PROMET.si/DARS PIC.

The service polls every `TRAFFIC_SYNC_INTERVAL_SECONDS` (default 60 seconds). Provider IDs are stored internally to avoid duplicate imports. Events missing from a successful feed are marked `RESOLVED`.

When a new incident is detected, Traffic queues it and sends the existing `POST /notifications` request with the authenticated user's bearer token. It does not change the Notifications service. Pending notifications are retried on the next authenticated Traffic request if the first call fails. The Notifications implementation stores the notification for stations to fetch

## Docker

The service listens on port `8000` inside Docker. Compose publishes the API on `9006` and its dedicated MongoDB on `7006`.
