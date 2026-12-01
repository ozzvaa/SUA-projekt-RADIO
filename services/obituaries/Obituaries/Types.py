from datetime import datetime
from typing import Optional

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, field_validator


class ObituaryStatus:
    DRAFT = "draft"
    PENDING = "pending"
    PAID = "paid"
    PUBLISHED = "published"
    CANCELLED = "cancelled"


class ObituaryInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deceased_name: str = Field(min_length=2, max_length=150)
    description: str = Field(min_length=1, max_length=3000)
    funeral_location: str = Field(min_length=1, max_length=300)
    funeral_at: AwareDatetime

    @field_validator("deceased_name", "description", "funeral_location")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Value must not be empty")
        return value


class ObituaryUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    deceased_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    description: Optional[str] = Field(default=None, min_length=1, max_length=3000)
    funeral_location: Optional[str] = Field(default=None, min_length=1, max_length=300)
    funeral_at: Optional[AwareDatetime] = None

    @field_validator("deceased_name", "description", "funeral_location")
    @classmethod
    def strip_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Value must not be empty")
        return value


class Obituary(BaseModel):
    id: str
    deceased_name: str
    description: str
    funeral_location: str
    funeral_at: datetime
    status: str
    created_at: datetime
    updated_at: datetime


class AuthenticateResponse(BaseModel):
    authenticated: bool
    user_id: str
    role: str
