import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(app: INestApplication, serverUrl: string): void {
  const config = new DocumentBuilder()
    .setTitle('Weather API')
    .setDescription('Weather service: locations and weather reports from Open-Meteo.')
    .setVersion('1.0.0')
    .addServer(serverUrl)
    .addBearerAuth()
    .build();

  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: 'openapi.json',
    yamlDocumentUrl: 'openapi.yaml',
  });
}
