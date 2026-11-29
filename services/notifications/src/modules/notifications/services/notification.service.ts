import { Injectable, NotFoundException } from '@nestjs/common';
import { NotificationEntity } from '../../../../libs/db/entities/notification.entity';
import { UsersService } from '../../auth/services/users.service';
import { BroadcastNotificationRequest } from '../dtos/request/broadcast-notification.request';
import { CreateNotificationRequest } from '../dtos/request/create-notification.request';
import { BroadcastResponse } from '../dtos/response/broadcast.response';
import { NotificationResponse } from '../dtos/response/notification.response';
import { NotificationMapper } from '../mappers/notification.mapper';
import { NotificationRepository } from '../repositories/notification.repository';

@Injectable()
export class NotificationService {
  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly notificationMapper: NotificationMapper,
    private readonly usersService: UsersService,
  ) {}

  async getAll(userId: string, unread?: boolean): Promise<NotificationResponse[]> {
    const notifications = await this.notificationRepository.findByUserId(userId, unread);
    return this.notificationMapper.buildNotificationResponses(notifications);
  }

  async getById(userId: string, id: string): Promise<NotificationResponse> {
    const notification = await this.getOwnedEntity(userId, id);
    return this.notificationMapper.buildNotificationResponse(notification);
  }

  async create(body: CreateNotificationRequest): Promise<NotificationResponse> {
    const notification = await this.notificationRepository.create(body);
    return this.notificationMapper.buildNotificationResponse(notification);
  }

  async broadcast(body: BroadcastNotificationRequest): Promise<BroadcastResponse> {
    const userIds = await this.usersService.getIdsByRole('user');
    await this.notificationRepository.createMany(
      userIds.map((userId) => ({ userId, title: body.title, message: body.message })),
    );
    return { sent: userIds.length };
  }

  async markAsRead(userId: string, id: string): Promise<void> {
    await this.getOwnedEntity(userId, id);
    await this.notificationRepository.markAsRead(id);
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationRepository.markAllAsRead(userId);
  }

  async delete(userId: string, id: string): Promise<void> {
    await this.getOwnedEntity(userId, id);
    await this.notificationRepository.delete(id);
  }

  async deleteAll(userId: string): Promise<void> {
    await this.notificationRepository.deleteByUserId(userId);
  }

  private async getOwnedEntity(userId: string, id: string): Promise<NotificationEntity> {
    const notification = await this.notificationRepository.findById(id);
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Notification not found');
    }
    return notification;
  }
}
