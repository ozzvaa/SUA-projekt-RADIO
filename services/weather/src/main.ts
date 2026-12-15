import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { LoggingMiddleware } from './modules/logging/middleware/logging.middleware';
import { CORRELATION_HEADER } from './utils/correlation/correlation-context';
import { setupSwagger } from './utils/config/swagger.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors({
    origin: configService.get<string>('CORS_ORIGINS', 'http://localhost:8081'),
    exposedHeaders: [CORRELATION_HEADER],
  });
  app.enableShutdownHooks();

  setupSwagger(app, configService.get<string>('PUBLIC_URL', 'http://localhost:9003'));

  const loggingMiddleware = app.get(LoggingMiddleware);
  app.use(loggingMiddleware.use.bind(loggingMiddleware));

  await app.listen(configService.get<number>('PORT', 8000));
}
void bootstrap();
