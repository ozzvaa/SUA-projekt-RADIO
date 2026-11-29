import { Module } from '@nestjs/common';
import { DbModule } from '../../../libs/db/db.module';
import { AuthModule } from '../auth/auth.module';
import { NotificationsController } from './controllers/notifications.controller';
import { NotificationMapper } from './mappers/notification.mapper';
import { NotificationRepository } from './repositories/notification.repository';
import { NotificationService } from './services/notification.service';

@Module({
  imports: [DbModule, AuthModule],
  controllers: [NotificationsController],
  providers: [NotificationService, NotificationRepository, NotificationMapper],
})
export class NotificationsModule {}
