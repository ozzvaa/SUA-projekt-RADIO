from enum import StrEnum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


class EventType(StrEnum):
    INCIDENT = "INCIDENT"
    CONGESTION = "CONGESTION"
    ROAD_CLOSURE = "ROAD_CLOSURE"


class EventStatus(StrEnum):
    ACTIVE = "ACTIVE"
    PLANNED = "PLANNED"
    RESOLVED = "RESOLVED"
    CANCELLED = "CANCELLED"


class TrafficEventInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: EventType
    location: str = Field(min_length=1, max_length=300)
    description: str = Field(min_length=1, max_length=2000)
    status: EventStatus = EventStatus.ACTIVE

    @field_validator("location", "description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Value must not be empty")
        return value


class TrafficEventUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    type: Optional[EventType] = None
    location: Optional[str] = Field(default=None, min_length=1, max_length=300)
    description: Optional[str] = Field(default=None, min_length=1, max_length=2000)

    @field_validator("location", "description")
    @classmethod
    def strip_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Value must not be empty")
        return value


class EventStatusUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: EventStatus


class TrafficEvent(BaseModel):
    id: str
    type: EventType
    location: str
    description: str
    status: EventStatus


class AuthenticateResponse(BaseModel):
    authenticated: bool
    user_id: str
    role: str
