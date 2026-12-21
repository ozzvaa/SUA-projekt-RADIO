import os
from datetime import date, datetime, time

from fastapi import FastAPI
from pymongo import MongoClient

from Logging.connection import get_connection

app = FastAPI(title="Logging API")

client = MongoClient(os.getenv("LOGGING_DATABASE_URL", "mongodb://logging-db:27017/logging_db"))
logs = client.get_database()["logs"]


@app.get("/health")
def health_check():
    return {"status": "ok"}


@app.post("/logs")
def save_logs():
    connection = get_connection()
    channel = connection.channel()
    channel.queue_declare(queue="logs_queue", durable=True)

    count = 0
    while True:
        method, properties, body = channel.basic_get(queue="logs_queue")
        if method is None:
            break
        logs.insert_one({"message": body.decode(), "saved_at": datetime.now()})
        channel.basic_ack(method.delivery_tag)
        count += 1

    connection.close()
    return {"saved": count}


@app.get("/logs/{date_from}/{date_to}")
def get_logs(date_from: date, date_to: date):
    start = datetime.combine(date_from, time.min)
    end = datetime.combine(date_to, time.max)
    return list(logs.find({"saved_at": {"$gte": start, "$lte": end}}, {"_id": 0}))


@app.delete("/logs")
def delete_logs():
    result = logs.delete_many({})
    return {"deleted": result.deleted_count}
