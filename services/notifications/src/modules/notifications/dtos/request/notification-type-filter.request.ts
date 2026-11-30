import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { NotificationType } from '../../../../../libs/db/enums/notification-type.enum';

export class NotificationTypeFilterRequest {
  @ApiPropertyOptional({ enum: NotificationType, description: 'Only notifications of this type' })
  @IsOptional()
  @IsEnum(NotificationType)
  type?: NotificationType;
}
