import pika
import os

HOST = "rabbitmq"
PORT = os.getenv("RABBITMQ_HOST")

def get_connection():
    credentials = pika.PlainCredentials("guest", "guest")

    parameters = pika.ConnectionParameters(
        host="rabbitmq",
        port=5672,
        credentials=credentials
    )

    # Vzpostavi povezavo z RabbitMQ.
    return pika.Connection(parameters)