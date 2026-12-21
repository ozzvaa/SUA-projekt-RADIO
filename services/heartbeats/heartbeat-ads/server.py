import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pymongo import DESCENDING

from Heartbeats.connection import get_client, get_database, get_heartbeats_collection
from Heartbeats.Types import CreateHeartbeat, Heartbeat, ServiceName, ServiceStatus

# A service whose last heartbeat is older than this is reported as "down".
HEARTBEAT_TIMEOUT_SECONDS = int(os.getenv("HEARTBEAT_TIMEOUT_SECONDS", "60"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.mongo_client = get_client()
    app.state.heartbeats = get_heartbeats_collection(get_database(app.state.mongo_client))
    yield
    app.state.mongo_client.close()


openapi_tags = [
    {"name": "Heartbeats", "description": "Receive heartbeats and report service health."},
]

app = FastAPI(
    title="RADIO Ads Heartbeat API",
    description="Heartbeat service for advertisement-related services",
    version="1.0.0",
    openapi_tags=openapi_tags,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8081"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def to_heartbeat(document: dict) -> Heartbeat:
    return Heartbeat(id=str(document.pop("_id")), **document)


def to_service_status(document: dict) -> ServiceStatus:
    last = document["timestamp"]
    elapsed = (datetime.now(timezone.utc) - last).total_seconds()
    status = document["status"] if elapsed <= HEARTBEAT_TIMEOUT_SECONDS else "down"
    return ServiceStatus(
        service=document["service"],
        status=status,
        last_heartbeat=last,
        seconds_since_last_heartbeat=round(elapsed, 3),
    )


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.get("/heartbeats/status", response_model=list[ServiceStatus], tags=["Heartbeats"],
         summary="Get status of all services",
         description="Returns the current status of every service that has sent at least one heartbeat.")
def get_services_status():
    latest = app.state.heartbeats.aggregate([
        {"$sort": {"timestamp": DESCENDING}},
        {"$group": {"_id": "$service", "doc": {"$first": "$$ROOT"}}},
        {"$replaceRoot": {"newRoot": "$doc"}},
        {"$sort": {"service": 1}},
    ])
    return [to_service_status(document) for document in latest]


@app.get("/heartbeats/status/{service_name}", response_model=ServiceStatus, tags=["Heartbeats"],
         summary="Get status of one service",
         description="Returns the current status of a single service based on its latest heartbeat.")
def get_service_status(service_name: ServiceName):
    document = app.state.heartbeats.find_one(
        {"service": service_name}, sort=[("timestamp", DESCENDING)]
    )
    if document is None:
        raise HTTPException(status_code=404, detail="Service not found")
    return to_service_status(document)


@app.get("/heartbeats/history/{service_name}", response_model=list[Heartbeat], tags=["Heartbeats"],
         summary="Get heartbeat history of one service",
         description="Returns the heartbeats of a single service, newest first.")
def get_service_history(service_name: ServiceName, limit: int = Query(100, ge=1, le=1000)):
    documents = app.state.heartbeats.find(
        {"service": service_name}, sort=[("timestamp", DESCENDING)], limit=limit
    )
    history = [to_heartbeat(document) for document in documents]
    if not history:
        raise HTTPException(status_code=404, detail="Service not found")
    return history


@app.post("/heartbeats", status_code=201, response_model=Heartbeat, tags=["Heartbeats"],
          summary="Post a heartbeat",
          description="Stores a heartbeat sent by a service.")
def post_heartbeat(heartbeat: CreateHeartbeat):
    document = {**heartbeat.model_dump(), "timestamp": datetime.now(timezone.utc)}
    result = app.state.heartbeats.insert_one(document)
    document["_id"] = result.inserted_id
    return to_heartbeat(document)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="0.0.0.0", port=8000)
