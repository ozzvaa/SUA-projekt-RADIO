from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

ServiceName = Literal["ads", "notifications", "obituaries", "payments", "traffic", "users", "weather"]
HeartbeatStatus = Literal["up", "down"]


class CreateHeartbeat(BaseModel):
    service: ServiceName = Field(..., description="Name of the service sending the heartbeat")
    status: HeartbeatStatus = Field("up", description="Status reported by the service")

    model_config = {"json_schema_extra": {"examples": [{"service": "users", "status": "up"}]}}


class Heartbeat(BaseModel):
    id: str
    service: ServiceName
    status: HeartbeatStatus
    timestamp: datetime

    model_config = {"json_schema_extra": {"examples": [
        {"id": "6b29141c53f94a470f23c4e2", "service": "users", "status": "up", "timestamp": "2026-12-21T12:00:00Z"}
    ]}}


class ServiceStatus(BaseModel):
    service: ServiceName
    status: HeartbeatStatus
    last_heartbeat: datetime
    seconds_since_last_heartbeat: float

    model_config = {"json_schema_extra": {"examples": [
        {"service": "users", "status": "up", "last_heartbeat": "2026-12-21T12:00:00Z", "seconds_since_last_heartbeat": 4.2}
    ]}}
