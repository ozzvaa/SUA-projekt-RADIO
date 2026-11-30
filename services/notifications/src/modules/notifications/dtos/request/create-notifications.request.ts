import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested } from 'class-validator';
import { CreateNotificationRequest } from './create-notification.request';

export class CreateNotificationsRequest {
  @ApiProperty({ type: CreateNotificationRequest, isArray: true })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CreateNotificationRequest)
  notifications: CreateNotificationRequest[];
}
