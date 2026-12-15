import { Module } from '@nestjs/common';
import { LoggingMiddleware } from './middleware/logging.middleware';
import { LoggerService } from './services/logger.service';
import { RabbitMqService } from './services/rabbitmq.service';

@Module({
  providers: [RabbitMqService, LoggerService, LoggingMiddleware],
})
export class LoggingModule {}
