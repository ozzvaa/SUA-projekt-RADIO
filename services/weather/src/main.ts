import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupSwagger } from './utils/config/swagger.config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableCors({ origin: configService.get<string>('CORS_ORIGINS', 'http://localhost:8081') });
  app.enableShutdownHooks();

  setupSwagger(app, configService.get<string>('PUBLIC_URL', 'http://localhost:9003'));

  await app.listen(configService.get<number>('PORT', 8000));
}
void bootstrap();
