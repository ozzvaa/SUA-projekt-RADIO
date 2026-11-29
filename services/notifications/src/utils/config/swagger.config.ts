import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export function setupSwagger(app: INestApplication, serverUrl: string): void {
  const config = new DocumentBuilder()
    .setTitle('Notifications API')
    .setDescription(
      'Notifications service: stations send notifications, users fetch and read them.',
    )
    .setVersion('1.0.0')
    .addServer(serverUrl)
    .addBearerAuth()
    .build();

  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
    jsonDocumentUrl: 'openapi.json',
    yamlDocumentUrl: 'openapi.yaml',
  });
}
