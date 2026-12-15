import { Injectable } from '@nestjs/common';
import { RabbitMqService } from './rabbitmq.service';

const APP_NAME = 'NotificationsService';

@Injectable()
export class LoggerService {
  constructor(private readonly rabbitMqService: RabbitMqService) {}

  async logRequest(
    path: string,
    correlationId: string,
    method: string,
    status: number,
    ip: string,
    userId: string,
  ) {
    const level = status >= 500 ? 'Error' : status >= 400 ? 'Warn' : 'Info';
    const timestamp = new Date().toLocaleString('sv-SE');
    const message = `${timestamp.padEnd(20)} ${level.padEnd(6)} ${path} ${correlationId} ${APP_NAME} - ${method} completed with status ${status}, IP: ${ip}, user: ${userId}`;

    try {
      await this.rabbitMqService.publish(message);
    } catch (error) {
      console.error('Failed to publish request log:', error);
    }
  }
}
