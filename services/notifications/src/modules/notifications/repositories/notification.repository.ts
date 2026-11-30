import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationStateEntity } from '../../../../libs/db/entities/notification-state.entity';
import { NotificationEntity } from '../../../../libs/db/entities/notification.entity';
import { NotificationType } from '../../../../libs/db/enums/notification-type.enum';

@Injectable()
export class NotificationRepository {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notificationRepository: Repository<NotificationEntity>,
    @InjectRepository(NotificationStateEntity)
    private readonly stateRepository: Repository<NotificationStateEntity>,
  ) {}

  findForStation(
    stationId: string,
    type?: NotificationType,
    unread?: boolean,
  ): Promise<NotificationEntity[]> {
    const query = this.notificationRepository
      .createQueryBuilder('notification')
      .leftJoinAndSelect('notification.states', 'state', 'state.stationId = :stationId', {
        stationId,
      })
      .where('state.isHidden IS NOT TRUE')
      .orderBy('notification.createdAt', 'DESC');

    if (type) query.andWhere('notification.type = :type', { type });
    if (unread) query.andWhere('state.isRead IS NOT TRUE');

    return query.getMany();
  }

  findById(id: string): Promise<NotificationEntity | null> {
    return this.notificationRepository.findOneBy({ id });
  }

  create(data: Partial<NotificationEntity>[]): Promise<NotificationEntity[]> {
    return this.notificationRepository.save(this.notificationRepository.create(data));
  }

  async saveStates(states: Partial<NotificationStateEntity>[]): Promise<void> {
    if (states.length > 0)
      await this.stateRepository.upsert(states, ['notificationId', 'stationId']);
  }
}
