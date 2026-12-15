import os
from datetime import datetime
from uuid import uuid4

import pika


class RabbitMQConnection:
    def publish(self, message: str):
        credentials = pika.PlainCredentials(
            os.getenv("RABBITMQ_USERNAME", "rabbit"),
            os.getenv("RABBITMQ_PASSWORD", "rabbit"),
        )
        connection = pika.BlockingConnection(pika.ConnectionParameters(
            host=os.getenv("RABBITMQ_HOST", "rabbitmq"),
            port=int(os.getenv("RABBIT_MQ_PORT", "5672")),
            credentials=credentials,
        ))
        try:
            channel = connection.channel()
            channel.exchange_declare(exchange="logs_exchange", exchange_type="direct", durable=True)
            channel.queue_declare(queue="logs_queue", durable=True)
            channel.queue_bind(queue="logs_queue", exchange="logs_exchange", routing_key="log")
            channel.basic_publish(
                exchange="logs_exchange", routing_key="log", body=message.encode("utf-8"),
                properties=pika.BasicProperties(delivery_mode=2),
            )
        finally:
            connection.close()


class ServiceLogger:
    def __init__(self, app_name: str):
        self.app_name = app_name
        self.connection = RabbitMQConnection()

    @staticmethod
    def correlation_id(value: str | None, prefix: str) -> str:
        return value if value and value.strip() else f"{prefix}{uuid4().hex}"

    def log_request(self, path: str, correlation_id: str, method: str, status_code: int):
        level = "Error" if status_code >= 500 else "Warn" if status_code >= 400 else "Info"
        message = (f"{datetime.now().strftime('%Y-%m-%d %H:%M:%S'):<20} "
                   f"{level:<6} {path} {correlation_id} {self.app_name} - "
                   f"{method} completed with status {status_code}")
        self.connection.publish(message)
