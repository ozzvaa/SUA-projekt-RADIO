import os

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database

DATABASE_URL = os.getenv(
    "ADS_HEARTBEATS_DATABASE_URL",
    "mongodb://ads-heartbeats-db:27017/ads_heartbeats_db",
)


def get_client() -> MongoClient:
    # tz_aware=True so datetimes read back from Mongo are timezone-aware (UTC).
    client = MongoClient(DATABASE_URL, serverSelectionTimeoutMS=5000, tz_aware=True)
    # Fail early if MongoDB is unavailable.
    client.admin.command("ping")
    return client


def get_database(client: MongoClient) -> Database:
    return client.get_database()


def get_heartbeats_collection(database: Database) -> Collection:
    heartbeats = database["heartbeats"]
    heartbeats.create_index([("service", ASCENDING), ("timestamp", DESCENDING)])
    return heartbeats
