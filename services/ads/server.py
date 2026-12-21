import asyncio
import os
import hmac
from decimal import Decimal
from typing import Literal, Optional

import httpx
from fastapi import FastAPI, HTTPException, Depends, Header, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pymongo import MongoClient
from bson import ObjectId
from contextlib import asynccontextmanager
from fastapi.middleware.cors import CORSMiddleware

from Ads.Types import CreateAd, UpdateAd, TagModel, CostClass, Ad, AuthenticateResponse, AdResponse
from Ads.Seed import seed_database
from Ads.Logging import ServiceLogger
from Ads.Heartbeat import heartbeat_loop

security = HTTPBearer()


def get_user(token: str, correlation_id: str | None = None) -> AuthenticateResponse:
    try:
        response = app.state.users_api.post(
            "/users/authenticate",
            headers={"Authorization": f"Bearer {token}", "X-Correlation-ID": correlation_id or ""}
        )

        response.raise_for_status()

        print(response.json())

        return AuthenticateResponse(**response.json())

    except httpx.HTTPStatusError as e:
        if e.response.status_code in (401, 403):
            raise HTTPException(
                status_code=401,
                detail="Invalid or expired token"
            )

        raise HTTPException(
            status_code=502,
            detail="Users service error"
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Users service unavailable"
        )


def get_current_user(
        request: Request,
        credentials: HTTPAuthorizationCredentials = Depends(security),
) -> AuthenticateResponse:
    return get_user(credentials.credentials, request.state.correlation_id)


@asynccontextmanager
async def lifespan(app: FastAPI):
    mongo_url = os.getenv(
        "ADS_DATABASE_URL", "mongodb://ads-db:27017/ads_db"
    )
    app.state.mongo_client = MongoClient(mongo_url, serverSelectionTimeoutMS=5000)
    # Fail early if MongoDB is unavailable
    app.state.mongo_client.admin.command("ping")

    # Select database

    app.state.ads = app.state.mongo_client.get_database()["ads"]
    app.state.cost_classes = app.state.mongo_client.get_database()["ad_cost_classes"]
    app.state.tags = app.state.mongo_client.get_database()["ad_tags"]

    app.state.users_api = httpx.Client(
        base_url=os.getenv("USERS_API_URL", "http://users-api:8000"),
        timeout=5.0
    )
    app.state.payments_api = httpx.Client(
        base_url=os.getenv("PAYMENTS_API_URL", "http://payments-api:8000"),
        timeout=5.0
    )
    app.state.notifications_api = httpx.Client(
        base_url=os.getenv(
            "NOTIFICATIONS_API_URL",
            "http://notifications-api:8000"
        ),
        timeout=5.0
    )
    app.state.internal_key = os.getenv("PAYMENTS_INTERNAL_KEY")

    # Seed initial data
    seed_database(app.state.mongo_client.get_database())
    heartbeat_task = asyncio.create_task(heartbeat_loop("ads"))
    yield
    heartbeat_task.cancel()
    app.state.users_api.close()
    app.state.payments_api.close()
    app.state.mongo_client.close()
    app.state.notifications_api.close()

openapi_tags = [
    {
        "name": "Advertisements",
        "description": "Create, manage and retrieve advertisements. Users can manage their own draft advertisements and submit them for publishing."
    },
    {
        "name": "Advertisement Metadata",
        "description": "Retrieve available advertisement tags and pricing classes."
    },
    {
        "name": "Payments Integration",
        "description": "Internal endpoints used by the Payments service to retrieve payment information and confirm successful advertisement payments."
    }
]

app = FastAPI(
    title="RADIO Advertisements API",
    description="Advertisements Service",
    version="1.0.0",
    openapi_tags=openapi_tags,
    lifespan=lifespan
)

logger = ServiceLogger("AdsService")


@app.middleware("http")
async def correlation_and_logging(request: Request, call_next):
    correlation_id = logger.correlation_id(request.headers.get("X-Correlation-ID"), "9002")
    request.state.correlation_id = correlation_id
    status_code = 500
    try:
        response = await call_next(request)
        status_code = response.status_code
        response.headers["X-Correlation-ID"] = correlation_id
        return response
    finally:
        try:
            logger.log_request(request.url.path, correlation_id, request.method, status_code)
        except Exception as error:
            print(f"Failed to publish request log: {error}")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8081"],
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Correlation-ID"],
)


@app.get("/ads/tags", response_model=list[TagModel],
         tags=["Advertisement Metadata"],
         summary="Get advertisement tags",
         description="Returns all available tags that can be assigned to advertisements."
         )
def get_tags():
    tags = app.state.tags.find(
        {},
        {"_id": 0}
    )

    return [
        TagModel(
            id=tag["id"],
            name=tag["name"]
        )
        for tag in tags
    ]


@app.get("/ads/cost_classes", response_model=list[CostClass], tags=["Advertisement Metadata"],
         summary="Get pricing classes",
         description="Returns all available advertisement pricing classes, including their prices and durations."
         )
def get_cost_classes():
    cost_classes = app.state.cost_classes.find(
        {},
        {"_id": 0}
    )

    return [CostClass(**cost_class) for cost_class in cost_classes]


@app.get("/ads", response_model=list[AdResponse], tags=["Advertisements"],
         summary="List published advertisements",
         description="Returns published advertisements. Results can optionally be filtered by tag and pricing class."
         )
def list_published_ads(
        tag_id: Optional[Literal["tag_food", "tag_sport", "tag_technology", "tag_culture", "tag_events"]] = None,
        cost_class_id: Optional[Literal["cost_short", "cost_medium", "cost_long"]] = None
):
    filters = {"status": "published"}
    if tag_id is not None:
        filters["tags"] = tag_id
    if cost_class_id is not None:
        filters["cost_class_id"] = cost_class_id

    ads = app.state.ads.find(filters)
    return [
        AdResponse(id=str(ad.pop("_id")), **ad)
        for ad in ads
    ]


@app.get("/ads/list", response_model=list[Ad], tags=["Advertisements"],
         summary="List my advertisements",
         description="Returns all advertisements belonging to the authenticated user, including drafts and pending advertisements."
         )
def list_my_ads(authentication: AuthenticateResponse = Depends(get_current_user)):
    ads = app.state.ads.find({"owner_id": str(authentication.user_id)})
    return [Ad(id=str(ad.pop("_id")), **ad) for ad in ads]


@app.get("/ads/{ad_id}", response_model=Ad, tags=["Advertisements"],
         summary="Get advertisement",
         description="Retrieves an advertisement by its unique ID."
         )
def get_ad(ad_id: str):
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    ad = app.state.ads.find_one({"_id": ObjectId(ad_id)})
    if ad is None:
        raise HTTPException(status_code=404, detail="Advertisement not found")

    return Ad(id=str(ad.pop("_id")), **ad)


@app.post("/ads/create", status_code=201, response_model=Ad, tags=["Advertisements"],
          summary="Create advertisement",
          description="Creates a new advertisement in draft status for the authenticated user. Validates submitted tags."
          )
def create_ad(new_ad: CreateAd, authentication: AuthenticateResponse = Depends(get_current_user)):
    available_tags = {
        tag["id"]
        for tag in app.state.tags.find({}, {"id": 1})
    }

    # Validate submitted tags
    invalid_tags = set(new_ad.tags) - available_tags

    if invalid_tags:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid tag IDs: {list(invalid_tags)}"
        )

    ad = {
        "owner_id": str(authentication.user_id),
        **new_ad.model_dump(),
        "status": "draft"
    }

    result = app.state.ads.insert_one(ad)

    ad["id"] = str(result.inserted_id)

    return Ad(**ad)


@app.put("/ads/{ad_id}", response_model=Ad, tags=["Advertisements"],
         summary="Update advertisement",
         description="Updates an existing draft advertisement owned by the authenticated user. Published advertisements cannot be edited."
         )
def update_ad(
        ad_id: str,
        update: UpdateAd,
        authentication: AuthenticateResponse = Depends(get_current_user)
):
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    ad_id_object = ObjectId(ad_id)
    ad = app.state.ads.find_one({"_id": ad_id_object})
    if ad is None or ad.get("owner_id") != str(authentication.user_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    if ad.get("status", "draft") != "draft":
        raise HTTPException(status_code=409, detail="Only draft advertisements can be edited")

    updates = update.model_dump(exclude_unset=True)
    if "title" in updates and (updates["title"] is None or not updates["title"].strip()):
        raise HTTPException(status_code=400, detail="Title must not be empty")

    if "tags" in updates:
        available_tags = {tag["id"] for tag in app.state.tags.find({}, {"id": 1})}
        invalid_tags = set(updates["tags"]) - available_tags
        if invalid_tags:
            raise HTTPException(status_code=400, detail=f"Invalid tag IDs: {list(invalid_tags)}")

    if "cost_class_id" in updates and updates["cost_class_id"] is not None:
        available_cost_classes = {
            cost_class["id"]
            for cost_class in app.state.cost_classes.find({}, {"id": 1})
        }
        if updates["cost_class_id"] not in available_cost_classes:
            raise HTTPException(status_code=400, detail="Invalid cost class ID")

    if updates:
        app.state.ads.update_one({"_id": ad_id_object}, {"$set": updates})

    updated_ad = app.state.ads.find_one({"_id": ad_id_object})
    return Ad(id=str(updated_ad.pop("_id")), **updated_ad)


@app.delete(
    "/ads/{ad_id}",
    tags=["Advertisements"],
    summary="Delete advertisement",
    description="Permanently deletes an advertisement owned by the authenticated user."
)
def delete_ad(
        ad_id: str,
        authentication: AuthenticateResponse = Depends(get_current_user)
):
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    result = app.state.ads.delete_one({
        "_id": ObjectId(ad_id),
        "owner_id": str(authentication.user_id)
    })

    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Advertisement not found")

    return {"message": "Advertisement deleted successfully"}


@app.delete(
    "/ads/{ad_id}/expire",
    tags=["Advertisements"],
    summary="Expire advertisement",
    description="Changes the advertisement status to expired. The advertisement remains stored in the database."
)
def expire_ad(
        ad_id: str,
        authentication: AuthenticateResponse = Depends(get_current_user)
):
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    result = app.state.ads.update_one(
        {
            "_id": ObjectId(ad_id),
            "owner_id": str(authentication.user_id)
        },
        {"$set": {"status": "expired"}}
    )

    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Advertisement not found")

    return {"message": "Advertisement expired successfully"}

@app.put(
    "/ads/{ad_id}/restore",
    tags=["Advertisements"],
    summary="Restore advertisement",
    description="Restores an expired advertisement by changing its status back to draft. Only the advertisement owner can perform this operation."
)
def restore_ad(
        ad_id: str,
        authentication: AuthenticateResponse = Depends(get_current_user)
):
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    result = app.state.ads.update_one(
        {
            "_id": ObjectId(ad_id),
            "owner_id": str(authentication.user_id),
            "status": "expired"
        },
        {"$set": {"status": "draft"}}
    )

    if result.matched_count == 0:
        raise HTTPException(
            status_code=404,
            detail="Expired advertisement not found"
        )

    return {"message": "Advertisement restored successfully"}


@app.post("/ads/submit/{ad_id}", tags=["Advertisements"],
          summary="Submit advertisement for publishing",
          description="Initiates the payment process for an advertisement. After successful payment, the advertisement can be published."
          )
def submit_ad(
        ad_id: str,
        credentials: HTTPAuthorizationCredentials = Depends(security),
        authentication: AuthenticateResponse = Depends(get_current_user),
):
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    ad_id_object = ObjectId(ad_id)
    ad = app.state.ads.find_one({"_id": ad_id_object})
    if ad is None or ad.get("owner_id") != str(authentication.user_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    if ad.get("status", "draft") not in ("draft", "pending"):
        raise HTTPException(status_code=409, detail="Advertisement cannot be submitted for publishing")

    cost_class_id = ad.get("cost_class_id")
    cost_class = app.state.cost_classes.find_one({"id": cost_class_id}) if cost_class_id else None
    if cost_class is None:
        raise HTTPException(status_code=400, detail="A valid cost class is required to publish an advertisement")

    try:
        payment_response = app.state.payments_api.post(
            "/payments",
            json={"source": "ad", "sourceId": str(ad_id_object)},
            headers={
                "Authorization": f"Bearer {credentials.credentials}",
                "X-Service-Key": app.state.internal_key or ""
            }
        )
        payment_response.raise_for_status()
        payment_id = payment_response.json()["id"]
        app.state.ads.update_one(
            {"_id": ad_id_object, "status": "draft"},
            {"$set": {"status": "pending"}}
        )
        checkout_response = app.state.payments_api.post(
            f"/payments/{payment_id}/checkout",
            headers={"Authorization": f"Bearer {credentials.credentials}"}
        )
        checkout_response.raise_for_status()
    except httpx.HTTPStatusError:
        raise HTTPException(status_code=502, detail="Payments service rejected the payment request")
    except httpx.RequestError:
        raise HTTPException(status_code=503, detail="Payments service unavailable")

    updated_ad = app.state.ads.find_one({"_id": ad_id_object})
    return {
        "ad": Ad(id=str(updated_ad.pop("_id")), **updated_ad),
        "paymentId": payment_id,
        "checkoutUrl": checkout_response.json()["checkoutUrl"]
    }

@app.post(
    "/ads/{ad_id}/notify",
    tags=["Advertisements"],
    summary="Send advertisement notification",
    description="Sends a notification containing the advertisement content to the Notifications service. Only published advertisements can be sent."
)
def notify_ad(
        ad_id: str,
        credentials: HTTPAuthorizationCredentials = Depends(security),
        authentication: AuthenticateResponse = Depends(get_current_user)
):
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")

    ad = app.state.ads.find_one({
        "_id": ObjectId(ad_id),
        "owner_id": str(authentication.user_id),
        "status": "published"
    })

    if not ad:
        raise HTTPException(
            status_code=404,
            detail="Published advertisement not found"
        )

    try:
        response = app.state.notifications_api.post(
            "/notifications",
            json={
                "type": "ads",
                "content": ad["content"]
            }
            ,headers = {"Authorization": f"Bearer {credentials.credentials}"}

        )

        response.raise_for_status()

    except httpx.HTTPStatusError as e:
        print(e)
        raise HTTPException(
            status_code=502,
            detail="Notifications service rejected the request"
        )

    except httpx.RequestError:
        raise HTTPException(
            status_code=503,
            detail="Notifications service unavailable"
        )

    return {
        "message": "Advertisement notification sent successfully"
    }


def verify_internal_key(key: str | None):
    expected = os.getenv("PAYMENTS_INTERNAL_KEY")
    if not expected or not key or not hmac.compare_digest(expected, key):
        raise HTTPException(status_code=401, detail="Invalid service key")


@app.get("/ads/internal/{ad_id}/payment/quote", summary="Get advertisement payment quote",
         tags=["Payments Integration"],

         description="Returns the payment details for an advertisement. Requires a valid internal service key."
         )
def get_payment_quote(ad_id: str, x_service_key: str | None = Header(default=None)):
    verify_internal_key(x_service_key)
    if not ObjectId.is_valid(ad_id):
        raise HTTPException(status_code=404, detail="Advertisement not found")
    ad = app.state.ads.find_one({"_id": ObjectId(ad_id)})
    if ad is None or ad.get("status", "draft") not in ("draft", "pending"):
        raise HTTPException(status_code=404, detail="Payable advertisement not found")
    cost_class = app.state.cost_classes.find_one({"id": ad.get("cost_class_id")})
    if not cost_class:
        raise HTTPException(status_code=409, detail="Advertisement has no price")
    return {
        "sourceId": ad_id,
        "ownerId": ad["owner_id"],
        "status": ad.get("status", "draft"),
        "amountCents": int(Decimal(str(cost_class["price"])) * 100),
        "currency": "eur"
    }


@app.post("/ads/internal/{ad_id}/payment/confirm", tags=["Payments Integration"],
          summary="Confirm advertisement payment",
          description="Verifies payment details with the Payments service and publishes the advertisement after successful verification."
          )
def confirm_payment(ad_id: str, body: dict, x_service_key: str | None = Header(default=None)):
    verify_internal_key(x_service_key)
    if not ObjectId.is_valid(ad_id) or body.get("sourceId") != ad_id:
        raise HTTPException(status_code=400, detail="Invalid advertisement ID")
    payment_id = body.get("paymentId")
    if not isinstance(payment_id, str):
        raise HTTPException(status_code=400, detail="Invalid payment ID")
    try:
        response = app.state.payments_api.get(
            f"/internal/payments/{payment_id}",
            headers={"X-Service-Key": app.state.internal_key or ""}
        )
        response.raise_for_status()
    except httpx.HTTPError:
        raise HTTPException(status_code=503, detail="Cannot verify payment")
    payment = response.json()
    ad = app.state.ads.find_one({"_id": ObjectId(ad_id)})
    if not ad:
        raise HTTPException(status_code=404, detail="Advertisement not found")
    cost_class = app.state.cost_classes.find_one({"id": ad.get("cost_class_id")})
    amount = int(Decimal(str(cost_class["price"])) * 100) if cost_class else None
    if (payment.get("source") != "ad" or payment.get("sourceId") != ad_id
            or payment.get("userId") != ad["owner_id"] or payment.get("status") != "paid"
            or payment.get("amountCents") != amount or payment.get("currency") != "eur"):
        raise HTTPException(status_code=409, detail="Payment does not match advertisement")
    result = app.state.ads.update_one(
        {"_id": ObjectId(ad_id), "status": "pending"},
        {"$set": {"status": "published", "payment_id": payment_id}}
    )
    if result.modified_count == 0 and not (ad.get("status") == "published" and ad.get("payment_id") == payment_id):
        raise HTTPException(status_code=409, detail="Advertisement cannot be published")
    return {"published": True}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("server:app", host="0.0.0.0", port=8000)
