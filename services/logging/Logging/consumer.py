import pika
from Logging.connection import get_connection

# connection = get_connection()
# channel = connection.channel()

# channel.queue_declare(queue="logs_queue", durable=True)

# def callback(ch, method, properties, body):
#     print(f"Received: {body.decode()}")

# channel.basic_consume(
#     queue="logs_queue",
#     on_message_callback=callback,
#     auto_ack=True
# )

# print("Waiting for messages...")
# try:
#     input()
#     channel.start_consuming()
# except KeyboardInterrupt:
#     connection.close()
