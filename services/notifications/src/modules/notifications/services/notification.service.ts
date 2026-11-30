import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationType } from '../../../../libs/db/enums/notification-type.enum';
import { CreateNotificationRequest } from '../dtos/request/create-notification.request';
import { NotificationResponse } from '../dtos/response/notification.response';
import { NotificationMapper } from '../mappers/notification.mapper';
import { NotificationRepository } from '../repositories/notification.repository';

@Injectable()
export class NotificationService {
  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly notificationMapper: NotificationMapper,
  ) {}

  async getForStation(
    stationId: string,
    type?: NotificationType,
    unread?: boolean,
  ): Promise<NotificationResponse[]> {
    const notifications = await this.notificationRepository.findForStation(stationId, type, unread);
    return this.notificationMapper.buildNotificationResponses(notifications);
  }

  async create(
    userId: string,
    items: CreateNotificationRequest[],
  ): Promise<NotificationResponse[]> {
    const notifications = await this.notificationRepository.create(
      items.map((item) => ({ ...item, createdBy: userId })),
    );
    return this.notificationMapper.buildNotificationResponses(notifications);
  }

  async setRead(stationId: string, id: string, isRead: boolean): Promise<void> {
    await this.ensureExists(id);
    await this.notificationRepository.saveStates([{ notificationId: id, stationId, isRead }]);
  }

  async markAllAsRead(stationId: string, type?: NotificationType): Promise<void> {
    const notifications = await this.notificationRepository.findForStation(stationId, type, true);
    await this.notificationRepository.saveStates(
      notifications.map(({ id }) => ({ notificationId: id, stationId, isRead: true })),
    );
  }

  async hide(stationId: string, id: string): Promise<void> {
    await this.ensureExists(id);
    await this.notificationRepository.saveStates([
      { notificationId: id, stationId, isHidden: true },
    ]);
  }

  async hideAll(stationId: string, type?: NotificationType): Promise<void> {
    const notifications = await this.notificationRepository.findForStation(stationId, type);
    await this.notificationRepository.saveStates(
      notifications.map(({ id }) => ({ notificationId: id, stationId, isHidden: true })),
    );
  }

  private async ensureExists(id: string): Promise<void> {
    const notification = await this.notificationRepository.findById(id);
    if (!notification) throw new NotFoundException('Notification not found');
  }
}
