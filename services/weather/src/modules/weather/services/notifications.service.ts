import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { correlationHeaders } from '../../../utils/correlation/correlation-context';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly notificationsServiceUrl: string;

  constructor(configService: ConfigService) {
    this.notificationsServiceUrl = configService.get<string>(
      'NOTIFICATIONS_SERVICE_URL',
      'http://notifications-api:8000',
    );
  }

  async sendWeather(token: string, content: string): Promise<void> {
    const response = await fetch(`${this.notificationsServiceUrl}/notifications`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        ...correlationHeaders(),
      },
      body: JSON.stringify({ type: 'weather', content }),
    }).catch(() => null);

    if (!response?.ok) this.logger.warn('Could not send weather notification');
  }
}
