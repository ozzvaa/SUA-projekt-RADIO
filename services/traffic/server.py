import asyncio
import logging
import os
import re
from contextlib import asynccontextmanager
from typing import Optional
from xml.etree import ElementTree

import httpx
from bson import ObjectId
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo import MongoClient

from Traffic.Types import (
    AuthenticateResponse,
    EventStatus,
    EventStatusUpdate,
    EventType,
    TrafficEvent,
    TrafficEventInput,
    TrafficEventUpdate,
)

security = HTTPBearer()
logger = logging.getLogger("traffic")


@asynccontextmanager
async def lifespan(app: FastAPI):
    mongo_url = os.getenv("TRAFFIC_DATABASE_URL", "mongodb://traffic-db:27017/traffic_db")
    app.state.mongo_client = MongoClient(mongo_url, serverSelectionTimeoutMS=5000)
    app.state.mongo_client.admin.command("ping")
    app.state.events = app.state.mongo_client.get_database()["events"]
    app.state.events.create_index("_source_event_id", unique=True, sparse=True)
    app.state.users_api = httpx.Client(
        base_url=os.getenv("USERS_API_URL", "http://users-api:8000"), timeout=5.0
    )
    app.state.provider_api = httpx.Client(
        timeout=10.0
    )
    app.state.notifications_api = httpx.Client(
        base_url=os.getenv("NOTIFICATIONS_API_URL", "http://notifications-api:8000"), timeout=5.0
    )
    app.state.sync_task = asyncio.create_task(_periodic_sync())
    yield
    if app.state.sync_task:
        app.state.sync_task.cancel()
        try:
            await app.state.sync_task
        except asyncio.CancelledError:
            pass
    app.state.notifications_api.close()
    app.state.provider_api.close()
    app.state.users_api.close()
    app.state.mongo_client.close()


app = FastAPI(title="Traffic API", version="1.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8081"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
) -> AuthenticateResponse:
    try:
        response = app.state.users_api.post(
            "/users/authenticate",
            headers={"Authorization": f"Bearer {credentials.credentials}"},
        )
        response.raise_for_status()
        authenticated = AuthenticateResponse(**response.json())
        if not authenticated.authenticated:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        _deliver_pending_notifications(credentials.credentials)
        return authenticated
    except httpx.HTTPStatusError as error:
        if error.response.status_code in (401, 403):
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        raise HTTPException(status_code=502, detail="Users service error")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Users service unavailable")


def serialize_event(document: dict) -> TrafficEvent:
    return TrafficEvent(
        id=str(document["_id"]),
        type=document["type"],
        location=document["location"],
        description=document["description"],
        status=document.get("status", EventStatus.ACTIVE),
    )


def get_event_or_404(event_id: str) -> dict:
    if not ObjectId.is_valid(event_id):
        raise HTTPException(status_code=404, detail="Traffic event not found")
    event = app.state.events.find_one({"_id": ObjectId(event_id)})
    if event is None:
        raise HTTPException(status_code=404, detail="Traffic event not found")
    return event


@app.get("/traffic/events", response_model=list[TrafficEvent], tags=["Traffic"])
def list_events(
    type: Optional[EventType] = None,
    status: Optional[EventStatus] = None,
    area: Optional[str] = Query(default=None, min_length=1, max_length=100),
    _: AuthenticateResponse = Depends(get_current_user),
):
    filters = {}
    if type is not None:
        filters["type"] = type.value
    if status is not None:
        filters["status"] = status.value
    if area is not None:
        filters["location"] = {"$regex": re.escape(area.strip()), "$options": "i"}
    return [serialize_event(item) for item in app.state.events.find(filters).sort("_id", -1)]


@app.get("/traffic/events/{event_id}", response_model=TrafficEvent, tags=["Traffic"])
def get_event(event_id: str, _: AuthenticateResponse = Depends(get_current_user)):
    return serialize_event(get_event_or_404(event_id))


@app.post("/traffic/events", status_code=201, response_model=TrafficEvent, tags=["Traffic"])
def create_event(
    event: TrafficEventInput,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    _: AuthenticateResponse = Depends(get_current_user),
):
    document = event.model_dump(mode="json")
    result = app.state.events.insert_one(document)
    document["_id"] = result.inserted_id
    if document["type"] == EventType.INCIDENT.value:
        app.state.events.update_one({"_id": document["_id"]}, {"$set": {"_notification_pending": True}})
        _deliver_pending_notifications(credentials.credentials)
    return serialize_event(document)


def _xml_name(tag: str) -> str:
    return tag.rsplit("}", 1)[-1]


def _provider_records(payload: object) -> list[dict]:
    if isinstance(payload, (str, bytes)):
        try:
            root = ElementTree.fromstring(payload)
        except ElementTree.ParseError as error:
            raise HTTPException(status_code=502, detail="Traffic provider returned invalid XML") from error
        entries = [element for element in root.iter() if _xml_name(element.tag) == "entry"]
        if not entries and _xml_name(root.tag) != "feed":
            raise HTTPException(status_code=502, detail="Traffic provider response is not an Atom feed")
        records = []
        for entry in entries:
            record = {}
            for child in entry:
                name = _xml_name(child.tag)
                if name == "category":
                    record["category"] = child.attrib.get("term", "")
                elif name in {"title", "id", "updated", "summary"}:
                    record[name] = (child.text or "").strip()
            records.append(record)
        return records
    if isinstance(payload, list):
        return [row for row in payload if isinstance(row, dict)]
    if not isinstance(payload, dict):
        raise HTTPException(status_code=502, detail="Traffic provider returned invalid data")
    if isinstance(payload.get("features"), list):
        return [
            feature["properties"]
            for feature in payload["features"]
            if isinstance(feature, dict) and isinstance(feature.get("properties"), dict)
        ]
    for key in ("events", "results", "data"):
        if isinstance(payload.get(key), list):
            return [row for row in payload[key] if isinstance(row, dict)]
    raise HTTPException(status_code=502, detail="Traffic provider response format is not supported")


def _normalize_provider_event(row: dict) -> Optional[dict]:
    event_id = row.get("EntityId") or row.get("id") or row.get("event_id")
    title = str(row.get("title") or "").strip()
    cause = str(row.get("vzrok") or row.get("category") or row.get("type") or "")
    description = str(row.get("opis") or row.get("description") or row.get("summary") or "").strip()
    location = str(
        row.get("cesta") or row.get("location") or row.get("road")
        or (title.rsplit(":", 1)[0].strip() if ":" in title else "")
    ).strip()
    if not event_id or not description or not location:
        return None

    searchable = f"{cause} {title} {description}".casefold()
    if any(word in searchable for word in ("zapor", "zaprta", "zaprto", "zaprt", "closed", "closure")):
        event_type = EventType.ROAD_CLOSURE
    elif any(word in searchable for word in (
        "zastoj", "kolona", "zgostitev prometa", "congestion", "oviran promet",
        "izmenično enosmerni promet", "promet poteka izmenično", "upočasnjen promet",
    )):
        event_type = EventType.CONGESTION
    else:
        event_type = EventType.INCIDENT
    return {
        "_source_event_id": str(event_id),
        "type": event_type.value,
        "location": location,
        "description": description,
        "status": EventStatus.ACTIVE.value,
    }


def _notify_incident(event: dict, token: str) -> bool:
    try:
        response = app.state.notifications_api.post(
            "/notifications",
            headers={"Authorization": f"Bearer {token}"},
            json={"type": "traffic", "content": f"{event['location']}: {event['description']}"},
        )
        response.raise_for_status()
        return True
    except httpx.HTTPError:
        logger.exception("Could not create traffic notification")
        return False


def _deliver_pending_notifications(token: str) -> None:
    pending = app.state.events.find({"_notification_pending": True, "type": EventType.INCIDENT.value})
    for event in pending:
        if _notify_incident(event, token):
            app.state.events.update_one({"_id": event["_id"]}, {"$set": {"_notification_pending": False}})


def _sync_provider_events() -> dict:
    try:
        feed_url = os.getenv(
            "TRAFFIC_PROVIDER_URL", "https://www.promet.si/dc/b2b.dogodki.rss"
        )
        response = app.state.provider_api.get(feed_url)
        response.raise_for_status()
        records = _provider_records(response.content)
    except (httpx.HTTPError, ValueError):
        raise HTTPException(status_code=503, detail="Traffic provider unavailable")

    imported = 0
    seen_ids = set()
    for record in records:
        event = _normalize_provider_event(record)
        provider_id = record.get("EntityId") or record.get("id") or record.get("event_id")
        if provider_id:
            seen_ids.add(str(provider_id))
        if event is None:
            continue
        update = {"$set": event}
        if event["type"] == EventType.INCIDENT.value:
            update["$setOnInsert"] = {"_notification_pending": True}
        app.state.events.update_one(
            {"_source_event_id": event["_source_event_id"]}, update, upsert=True
        )
        imported += 1

    app.state.events.update_many(
        {"_source_event_id": {"$exists": True, "$nin": list(seen_ids)}, "status": EventStatus.ACTIVE.value},
        {"$set": {"status": EventStatus.RESOLVED.value}},
    )
    return {"imported": imported, "source": "PROMET.si RSS"}


async def _periodic_sync() -> None:
    interval = max(30, int(os.getenv("TRAFFIC_SYNC_INTERVAL_SECONDS", "60")))
    while True:
        try:
            result = await asyncio.to_thread(_sync_provider_events)
            logger.info("Traffic provider sync completed: %s", result)
        except Exception:
            logger.exception("Periodic traffic provider sync failed")
        await asyncio.sleep(interval)


@app.post("/traffic/events/sync", tags=["Traffic"])
def sync_events(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    _: AuthenticateResponse = Depends(get_current_user),
):
    result = _sync_provider_events()
    _deliver_pending_notifications(credentials.credentials)
    return result


@app.put("/traffic/events/{event_id}", response_model=TrafficEvent, tags=["Traffic"])
def update_event(
    event_id: str,
    updates: TrafficEventUpdate,
    _: AuthenticateResponse = Depends(get_current_user),
):
    get_event_or_404(event_id)
    changes = updates.model_dump(exclude_unset=True, exclude_none=True, mode="json")
    if not changes:
        raise HTTPException(status_code=400, detail="No updates provided")
    app.state.events.update_one({"_id": ObjectId(event_id)}, {"$set": changes})
    return serialize_event(get_event_or_404(event_id))


@app.put("/traffic/events/{event_id}/status", response_model=TrafficEvent, tags=["Traffic"])
def update_event_status(
    event_id: str,
    update: EventStatusUpdate,
    _: AuthenticateResponse = Depends(get_current_user),
):
    get_event_or_404(event_id)
    app.state.events.update_one(
        {"_id": ObjectId(event_id)}, {"$set": {"status": update.status.value}}
    )
    return serialize_event(get_event_or_404(event_id))


@app.delete("/traffic/events", tags=["Traffic"])
def delete_events_by_status(
    status: EventStatus = Query(...),
    _: AuthenticateResponse = Depends(get_current_user),
):
    result = app.state.events.delete_many({"status": status.value})
    return {"deleted": result.deleted_count}


@app.delete("/traffic/events/{event_id}", tags=["Traffic"])
def delete_event(event_id: str, _: AuthenticateResponse = Depends(get_current_user)):
    get_event_or_404(event_id)
    app.state.events.delete_one({"_id": ObjectId(event_id)})
    return {"deleted": True}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="0.0.0.0", port=8000)
