import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { NotificationType } from '../enums/notification-type.enum';
import { NotificationStateEntity } from './notification-state.entity';

@Entity('notifications')
@Index('IDX_notifications_type_created_at', ['type', 'createdAt'])
export class NotificationEntity {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_notifications' })
  id: string;

  @Column({ type: 'enum', enum: NotificationType, enumName: 'notification_type' })
  type: NotificationType;

  @Column({ type: 'text' })
  content: string;

  @Column({ name: 'created_by', type: 'varchar', length: 24 })
  createdBy: string;

  @OneToMany(() => NotificationStateEntity, (state) => state.notification)
  states: NotificationStateEntity[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
