import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { NotificationStateEntity } from './entities/notification-state.entity';
import { NotificationEntity } from './entities/notification.entity';

@Module({
  imports: [TypeOrmModule.forFeature([NotificationEntity, NotificationStateEntity])],
  exports: [TypeOrmModule],
})
export class DbModule {}
