import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { NotificationEntity } from './notification.entity';

@Entity('notification_states')
export class NotificationStateEntity {
  @PrimaryColumn({
    name: 'notification_id',
    type: 'uuid',
    primaryKeyConstraintName: 'PK_notification_states',
  })
  notificationId: string;

  @PrimaryColumn({
    name: 'station_id',
    type: 'varchar',
    length: 24,
    primaryKeyConstraintName: 'PK_notification_states',
  })
  stationId: string;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  isRead: boolean;

  @Column({ name: 'is_hidden', type: 'boolean', default: false })
  isHidden: boolean;

  @ManyToOne(() => NotificationEntity, (notification) => notification.states, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'notification_id',
    foreignKeyConstraintName: 'FK_notification_states_notification',
  })
  notification: NotificationEntity;
}
