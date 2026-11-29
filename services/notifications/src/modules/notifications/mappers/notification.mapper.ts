import { Injectable } from '@nestjs/common';
import { NotificationEntity } from '../../../../libs/db/entities/notification.entity';
import { NotificationResponse } from '../dtos/response/notification.response';

@Injectable()
export class NotificationMapper {
  buildNotificationResponse(notification: NotificationEntity): NotificationResponse {
    return {
      id: notification.id,
      userId: notification.userId,
      title: notification.title,
      message: notification.message,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    };
  }

  buildNotificationResponses(notifications: NotificationEntity[]): NotificationResponse[] {
    return notifications.map((notification) => this.buildNotificationResponse(notification));
  }
}
