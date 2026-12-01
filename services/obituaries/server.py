import hmac
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional

import httpx
from bson import ObjectId
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pymongo import MongoClient

from Obituaries.Types import AuthenticateResponse, Obituary, ObituaryInput, ObituaryStatus, ObituaryUpdate


security = HTTPBearer()


@asynccontextmanager
async def lifespan(app: FastAPI):
    mongo_url = os.getenv("OBITUARIES_DATABASE_URL", "mongodb://obituaries-db:27017/obituaries_db")
    app.state.mongo_client = MongoClient(mongo_url, serverSelectionTimeoutMS=5000, tz_aware=True)
    app.state.mongo_client.admin.command("ping")
    app.state.obituaries = app.state.mongo_client.get_database()["obituaries"]
    app.state.obituaries.create_index([("owner_id", 1), ("created_at", -1)])
    app.state.obituaries.create_index("status")
    app.state.users_api = httpx.Client(
        base_url=os.getenv("USERS_API_URL", "http://users-api:8000"), timeout=5.0
    )
    app.state.payments_api = httpx.Client(
        base_url=os.getenv("PAYMENTS_API_URL", "http://payments-api:8000"), timeout=5.0
    )
    app.state.notifications_api = httpx.Client(
        base_url=os.getenv("NOTIFICATIONS_API_URL", "http://notifications-api:8000"), timeout=5.0
    )
    app.state.internal_key = os.getenv("PAYMENTS_INTERNAL_KEY", "")
    yield
    app.state.notifications_api.close()
    app.state.payments_api.close()
    app.state.users_api.close()
    app.state.mongo_client.close()


app = FastAPI(
    title="Obituaries API",
    description="Create, pay for, and publish funeral announcements.",
    version="1.0.0",
    lifespan=lifespan,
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
        user = AuthenticateResponse(**response.json())
        if not user.authenticated:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        return user
    except httpx.HTTPStatusError as error:
        if error.response.status_code in (401, 403):
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        raise HTTPException(status_code=502, detail="Users service error")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Users service unavailable")


def require_role(user: AuthenticateResponse, role: str) -> None:
    if user.role != role:
        raise HTTPException(status_code=403, detail=f"Only {role}s can perform this operation")


def verify_internal_key(key: Optional[str]) -> None:
    expected = app.state.internal_key
    if not expected or not key or not hmac.compare_digest(expected, key):
        raise HTTPException(status_code=401, detail="Invalid service key")


def get_obituary_or_404(obituary_id: str) -> dict:
    if not ObjectId.is_valid(obituary_id):
        raise HTTPException(status_code=404, detail="Obituary not found")
    obituary = app.state.obituaries.find_one({"_id": ObjectId(obituary_id)})
    if obituary is None:
        raise HTTPException(status_code=404, detail="Obituary not found")
    return obituary


def serialize_obituary(document: dict) -> Obituary:
    return Obituary(
        id=str(document["_id"]),
        deceased_name=document["deceased_name"],
        description=document["description"],
        funeral_location=document["funeral_location"],
        funeral_at=document["funeral_at"],
        status=document["status"],
        created_at=document["created_at"],
        updated_at=document["updated_at"],
    )


def verify_owner(document: dict, user: AuthenticateResponse) -> None:
    if document["owner_id"] != str(user.user_id):
        raise HTTPException(status_code=404, detail="Obituary not found")


def internal_headers() -> dict:
    if not app.state.internal_key:
        raise HTTPException(status_code=503, detail="Payment integration is not configured")
    return {"X-Service-Key": app.state.internal_key}


@app.get("/health", include_in_schema=False)
def health():
    return {"status": "ok"}


@app.get("/obituaries", response_model=list[Obituary], tags=["Obituaries"])
def list_obituaries(
    status: Optional[str] = Query(default=None, pattern="^(draft|pending|paid|published|cancelled)$"),
    user: AuthenticateResponse = Depends(get_current_user),
):
    if user.role == "station":
        filters = {"status": ObituaryStatus.PUBLISHED}
    else:
        filters = {"owner_id": str(user.user_id)}
        if status:
            filters["status"] = status
    return [serialize_obituary(row) for row in app.state.obituaries.find(filters).sort("created_at", -1)]


@app.get("/obituaries/{obituary_id}", response_model=Obituary, tags=["Obituaries"])
def get_obituary(obituary_id: str, user: AuthenticateResponse = Depends(get_current_user)):
    obituary = get_obituary_or_404(obituary_id)
    if user.role == "station":
        if obituary["status"] != ObituaryStatus.PUBLISHED:
            raise HTTPException(status_code=404, detail="Obituary not found")
    else:
        verify_owner(obituary, user)
    return serialize_obituary(obituary)


@app.post("/obituaries", status_code=201, response_model=Obituary, tags=["Obituaries"])
def create_obituary(
    obituary: ObituaryInput,
    user: AuthenticateResponse = Depends(get_current_user),
):
    require_role(user, "user")
    now = datetime.now(timezone.utc)
    document = {
        **obituary.model_dump(mode="python"),
        "owner_id": str(user.user_id),
        "status": ObituaryStatus.DRAFT,
        "payment_id": None,
        "notification_id": None,
        "created_at": now,
        "updated_at": now,
    }
    result = app.state.obituaries.insert_one(document)
    document["_id"] = result.inserted_id
    return serialize_obituary(document)


@app.post("/obituaries/{obituary_id}/submit", tags=["Payments"])
def submit_obituary(
    obituary_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    user: AuthenticateResponse = Depends(get_current_user),
):
    require_role(user, "user")
    obituary = get_obituary_or_404(obituary_id)
    verify_owner(obituary, user)
    if obituary["status"] not in (ObituaryStatus.DRAFT, ObituaryStatus.PENDING):
        raise HTTPException(status_code=409, detail="Obituary cannot be submitted for payment")
    try:
        payment_response = app.state.payments_api.post(
            "/payments",
            json={"source": "obituary", "sourceId": obituary_id},
            headers={
                "Authorization": f"Bearer {credentials.credentials}",
                **internal_headers(),
            },
        )
        payment_response.raise_for_status()
        payment = payment_response.json()
        checkout_response = app.state.payments_api.post(
            f"/payments/{payment['id']}/checkout",
            headers={"Authorization": f"Bearer {credentials.credentials}"},
        )
        checkout_response.raise_for_status()
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Payments service rejected the request")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Payments service unavailable")

    app.state.obituaries.update_one(
        {"_id": obituary["_id"], "status": {"$in": [ObituaryStatus.DRAFT, ObituaryStatus.PENDING]}},
        {"$set": {"status": ObituaryStatus.PENDING, "payment_id": payment["id"], "updated_at": datetime.now(timezone.utc)}},
    )
    return {
        "obituary": serialize_obituary(get_obituary_or_404(obituary_id)),
        "paymentId": payment["id"],
        "checkoutUrl": checkout_response.json()["checkoutUrl"],
    }


@app.post("/obituaries/{obituary_id}/publish", tags=["Notifications"])
def publish_obituary(
    obituary_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    user: AuthenticateResponse = Depends(get_current_user),
):
    require_role(user, "user")
    obituary = get_obituary_or_404(obituary_id)
    verify_owner(obituary, user)
    if obituary["status"] == ObituaryStatus.PUBLISHED:
        return serialize_obituary(obituary)
    if obituary["status"] != ObituaryStatus.PAID or not obituary.get("payment_id"):
        raise HTTPException(status_code=409, detail="Obituary must be paid before publication")
    try:
        response = app.state.notifications_api.post(
            "/notifications",
            headers={"Authorization": f"Bearer {credentials.credentials}"},
            json={
                "type": "obituaries",
                "content": (
                    f"Osmrtnica: {obituary['deceased_name']}. {obituary['description']} "
                    f"Pogreb: {obituary['funeral_location']}, "
                    f"{obituary['funeral_at'].isoformat()}."
                ),
            },
        )
        response.raise_for_status()
        notification = response.json()
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Notifications service rejected the request")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Notifications service unavailable")

    app.state.obituaries.update_one(
        {"_id": obituary["_id"], "status": ObituaryStatus.PAID},
        {"$set": {
            "status": ObituaryStatus.PUBLISHED,
            "notification_id": notification.get("id"),
            "updated_at": datetime.now(timezone.utc),
        }},
    )
    return serialize_obituary(get_obituary_or_404(obituary_id))


@app.put("/obituaries/{obituary_id}", response_model=Obituary, tags=["Obituaries"])
def update_obituary(
    obituary_id: str,
    updates: ObituaryUpdate,
    user: AuthenticateResponse = Depends(get_current_user),
):
    require_role(user, "user")
    obituary = get_obituary_or_404(obituary_id)
    verify_owner(obituary, user)
    if obituary["status"] != ObituaryStatus.DRAFT:
        raise HTTPException(status_code=409, detail="Only a draft obituary can be edited")
    changes = updates.model_dump(exclude_unset=True, exclude_none=True)
    if not changes:
        raise HTTPException(status_code=400, detail="No updates provided")
    changes["updated_at"] = datetime.now(timezone.utc)
    app.state.obituaries.update_one({"_id": obituary["_id"]}, {"$set": changes})
    return serialize_obituary(get_obituary_or_404(obituary_id))


@app.put("/obituaries/{obituary_id}/cancel", response_model=Obituary, tags=["Obituaries"])
def cancel_obituary(
    obituary_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    user: AuthenticateResponse = Depends(get_current_user),
):
    require_role(user, "user")
    obituary = get_obituary_or_404(obituary_id)
    verify_owner(obituary, user)
    if obituary["status"] not in (ObituaryStatus.DRAFT, ObituaryStatus.PENDING):
        raise HTTPException(status_code=409, detail="Paid or published obituaries cannot be canceled")
    if obituary.get("payment_id"):
        _cancel_payment(obituary["payment_id"], credentials.credentials)
    app.state.obituaries.update_one(
        {"_id": obituary["_id"], "status": {"$in": [ObituaryStatus.DRAFT, ObituaryStatus.PENDING]}},
        {"$set": {"status": ObituaryStatus.CANCELLED, "updated_at": datetime.now(timezone.utc)}},
    )
    return serialize_obituary(get_obituary_or_404(obituary_id))


def _cancel_payment(payment_id: str, token: Optional[str]) -> None:
    try:
        headers = {"Authorization": f"Bearer {token}"} if token else {}
        response = app.state.payments_api.get(f"/internal/payments/{payment_id}", headers=internal_headers())
        response.raise_for_status()
        payment = response.json()
        if payment["status"] == "pending":
            canceled = app.state.payments_api.delete(
                f"/payments/{payment_id}/checkout", headers=headers
            )
        elif payment["status"] == "draft":
            canceled = app.state.payments_api.delete(f"/payments/{payment_id}", headers=headers)
        elif payment["status"] in ("canceled", "failed"):
            return
        else:
            raise HTTPException(status_code=409, detail="Payment can no longer be canceled")
        canceled.raise_for_status()
    except HTTPException:
        raise
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Payments service rejected cancellation")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Payments service unavailable")


@app.delete("/obituaries/{obituary_id}", status_code=204, tags=["Obituaries"])
def delete_obituary(obituary_id: str, user: AuthenticateResponse = Depends(get_current_user)):
    require_role(user, "user")
    obituary = get_obituary_or_404(obituary_id)
    verify_owner(obituary, user)
    if obituary["status"] != ObituaryStatus.DRAFT or obituary.get("payment_id"):
        raise HTTPException(status_code=409, detail="Only an unsubmitted draft can be deleted")
    app.state.obituaries.delete_one({"_id": obituary["_id"]})


@app.delete("/obituaries/{obituary_id}/payment", status_code=204, tags=["Payments"])
def delete_payment(
    obituary_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    user: AuthenticateResponse = Depends(get_current_user),
):
    require_role(user, "user")
    obituary = get_obituary_or_404(obituary_id)
    verify_owner(obituary, user)
    if obituary["status"] != ObituaryStatus.PENDING or not obituary.get("payment_id"):
        raise HTTPException(status_code=409, detail="Obituary has no pending payment")
    _cancel_payment(obituary["payment_id"], credentials.credentials)
    app.state.obituaries.update_one(
        {"_id": obituary["_id"], "status": ObituaryStatus.PENDING},
        {"$set": {"status": ObituaryStatus.DRAFT, "updated_at": datetime.now(timezone.utc)}},
    )


@app.get("/obituaries/internal/{obituary_id}/payment/quote", tags=["Payments Integration"])
def get_payment_quote(obituary_id: str, x_service_key: Optional[str] = Header(default=None)):
    verify_internal_key(x_service_key)
    obituary = get_obituary_or_404(obituary_id)
    if obituary["status"] not in (ObituaryStatus.DRAFT, ObituaryStatus.PENDING):
        raise HTTPException(status_code=404, detail="Payable obituary not found")
    try:
        amount = int(os.getenv("OBITUARY_PRICE_CENTS", "2000"))
    except ValueError:
        raise HTTPException(status_code=503, detail="Obituary price is invalid")
    if amount <= 0:
        raise HTTPException(status_code=503, detail="Obituary price must be positive")
    return {
        "sourceId": obituary_id,
        "ownerId": obituary["owner_id"],
        "status": obituary["status"],
        "amountCents": amount,
        "currency": "eur",
    }


@app.post("/obituaries/internal/{obituary_id}/payment/confirm", tags=["Payments Integration"])
def confirm_payment(
    obituary_id: str,
    body: dict,
    x_service_key: Optional[str] = Header(default=None),
):
    verify_internal_key(x_service_key)
    obituary = get_obituary_or_404(obituary_id)
    if body.get("sourceId") != obituary_id or not isinstance(body.get("paymentId"), str):
        raise HTTPException(status_code=400, detail="Invalid payment confirmation")
    try:
        response = app.state.payments_api.get(
            f"/internal/payments/{body['paymentId']}", headers=internal_headers()
        )
        response.raise_for_status()
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=503, detail="Cannot verify payment")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Payments service unavailable")
    payment = response.json()
    try:
        expected_amount = int(os.getenv("OBITUARY_PRICE_CENTS", "2000"))
    except ValueError:
        raise HTTPException(status_code=503, detail="Obituary price is invalid")
    if (
        payment.get("source") != "obituary"
        or payment.get("sourceId") != obituary_id
        or payment.get("userId") != obituary["owner_id"]
        or payment.get("status") != "paid"
        or payment.get("amountCents") != expected_amount
        or payment.get("currency") != "eur"
        or body.get("amountCents") != expected_amount
        or body.get("currency") != "eur"
    ):
        raise HTTPException(status_code=409, detail="Payment does not match obituary")
    if obituary["status"] in (ObituaryStatus.PAID, ObituaryStatus.PUBLISHED) and obituary.get("payment_id") == payment["id"]:
        return {"confirmed": True}
    if obituary["status"] not in (ObituaryStatus.PENDING, ObituaryStatus.DRAFT):
        raise HTTPException(status_code=409, detail="Obituary cannot be confirmed")
    app.state.obituaries.update_one(
        {"_id": obituary["_id"], "status": {"$in": [ObituaryStatus.PENDING, ObituaryStatus.DRAFT]}},
        {"$set": {
            "status": ObituaryStatus.PAID,
            "payment_id": payment["id"],
            "updated_at": datetime.now(timezone.utc),
        }},
    )
    return {"confirmed": True}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="0.0.0.0", port=8000)
