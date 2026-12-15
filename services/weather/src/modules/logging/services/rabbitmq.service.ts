import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { connect } from 'amqplib';

@Injectable()
export class RabbitMqService {
  constructor(private readonly configService: ConfigService) {}

  async publish(message: string): Promise<void> {
    const connection = await connect({
      hostname: this.configService.get<string>('RABBITMQ_HOST', 'rabbitmq'),
      port: Number(this.configService.get<string>('RABBIT_MQ_PORT', '5672')),
      username: this.configService.get<string>('RABBITMQ_USERNAME', 'rabbit'),
      password: this.configService.get<string>('RABBITMQ_PASSWORD', 'rabbit'),
    });
    connection.on('error', (error: Error) => console.error(error.message));

    try {
      const channel = await connection.createChannel();
      await channel.assertExchange('logs_exchange', 'direct', { durable: true });
      await channel.assertQueue('logs_queue', { durable: true });
      await channel.bindQueue('logs_queue', 'logs_exchange', 'log');
      channel.publish('logs_exchange', 'log', Buffer.from(message), { persistent: true });
      await channel.close();
    } finally {
      await connection.close();
    }
  }
}
