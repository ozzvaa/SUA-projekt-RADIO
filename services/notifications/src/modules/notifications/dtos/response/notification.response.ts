import { ApiProperty } from '@nestjs/swagger';
import { NotificationType } from '../../../../../libs/db/enums/notification-type.enum';

export class NotificationResponse {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: NotificationType, example: NotificationType.Weather })
  type: NotificationType;

  @ApiProperty({ example: 'Koper: 6.2 °C, wind 13 km/h, humidity 60%.' })
  content: string;

  @ApiProperty({ example: '665f1c2b9d3e4a0012345678' })
  createdBy: string;

  @ApiProperty({ example: false, description: 'Read status for the calling station' })
  isRead: boolean;

  @ApiProperty()
  createdAt: Date;
}
