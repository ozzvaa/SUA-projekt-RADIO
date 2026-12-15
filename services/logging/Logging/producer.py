import pika
from Logging.connection import get_connection

connection = get_connection()

channel = connection.channel()

channel.exchange_declare(exchange='logs_exchange', exchange_type='direct', durable=True)
channel.queue_declare(queue='logs_queue', durable=True)
channel.queue_bind(
    queue="logs_queue",
    exchange="logs_exchange",
    routing_key="log"
)

channel.basic_publish(exchange='logs_exchange', routing_key='log', body='This should now work'.encode('utf-8'), properties=pika.BasicProperties(delivery_mode=2))

connection.close()