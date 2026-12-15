import pika
import os

HOST = os.getenv("RABBITMQ_HOST", "rabbitmq")
PORT = int(os.getenv("RABBIT_MQ_PORT", "5672"))
RABBIT_USERNAME = os.getenv("RABBITMQ_USERNAME", "rabbit")
RABBIT_PASSWORD = os.getenv("RABBITMQ_PASSWORD", "rabbit")

def get_connection():
    credentials = pika.PlainCredentials(RABBIT_USERNAME, RABBIT_PASSWORD)

    parameters = pika.ConnectionParameters(
        host=HOST,
        port=PORT,
        credentials=credentials
    )

    # Vzpostavi povezavo z RabbitMQ.
    return pika.BlockingConnection(parameters)
