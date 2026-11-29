import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationEntity } from '../../../../libs/db/entities/notification.entity';

@Injectable()
export class NotificationRepository {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notificationRepository: Repository<NotificationEntity>,
  ) {}

  findByUserId(userId: string, unread?: boolean): Promise<NotificationEntity[]> {
    return this.notificationRepository.find({
      where: unread ? { userId, isRead: false } : { userId },
      order: { createdAt: 'DESC' },
    });
  }

  findById(id: string): Promise<NotificationEntity | null> {
    return this.notificationRepository.findOneBy({ id });
  }

  create(data: Partial<NotificationEntity>): Promise<NotificationEntity> {
    return this.notificationRepository.save(this.notificationRepository.create(data));
  }

  async createMany(data: Partial<NotificationEntity>[]): Promise<void> {
    if (data.length > 0) await this.notificationRepository.insert(data);
  }

  async markAsRead(id: string): Promise<void> {
    await this.notificationRepository.update(id, { isRead: true });
  }

  async markAllAsRead(userId: string): Promise<void> {
    await this.notificationRepository.update({ userId, isRead: false }, { isRead: true });
  }

  async delete(id: string): Promise<void> {
    await this.notificationRepository.delete(id);
  }

  async deleteByUserId(userId: string): Promise<void> {
    await this.notificationRepository.delete({ userId });
  }
}
