from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field

HeartbeatStatus = Literal["up", "degraded", "down"]


class CreateHeartbeat(BaseModel):
    service: str = Field(..., min_length=1, description="Name of the service sending the heartbeat")
    status: HeartbeatStatus = Field("up", description="Status reported by the service")
    details: Optional[dict[str, Any]] = Field(None, description="Optional extra information")


class Heartbeat(BaseModel):
    id: str
    service: str
    status: HeartbeatStatus
    details: Optional[dict[str, Any]] = None
    timestamp: datetime


class ServiceStatus(BaseModel):
    service: str
    status: HeartbeatStatus
    last_heartbeat: datetime
    seconds_since_last_heartbeat: float
