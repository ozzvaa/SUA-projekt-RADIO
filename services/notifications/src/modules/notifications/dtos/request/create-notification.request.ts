import { ApiProperty } from '@nestjs/swagger';
import { IsMongoId } from 'class-validator';
import { BroadcastNotificationRequest } from './broadcast-notification.request';

export class CreateNotificationRequest extends BroadcastNotificationRequest {
  @ApiProperty({ example: '665f1c2b9d3e4a0012345678' })
  @IsMongoId()
  userId: string;
}
