import { Injectable } from '@nestjs/common';
import { NotificationEntity } from '../../../../libs/db/entities/notification.entity';
import { NotificationResponse } from '../dtos/response/notification.response';

@Injectable()
export class NotificationMapper {
  buildNotificationResponse(notification: NotificationEntity): NotificationResponse {
    return {
      id: notification.id,
      type: notification.type,
      content: notification.content,
      createdBy: notification.createdBy,
      isRead: notification.states?.[0]?.isRead ?? false,
      createdAt: notification.createdAt,
    };
  }

  buildNotificationResponses(notifications: NotificationEntity[]): NotificationResponse[] {
    return notifications.map((notification) => this.buildNotificationResponse(notification));
  }
}
