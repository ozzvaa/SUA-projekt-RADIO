import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { NotificationType } from '../../../../../libs/db/enums/notification-type.enum';

export class CreateNotificationRequest {
  @ApiProperty({ enum: NotificationType, example: NotificationType.Weather })
  @IsEnum(NotificationType)
  type: NotificationType;

  @ApiProperty({ example: 'Koper: 6.2 °C, wind 13 km/h, humidity 60%.' })
  @IsString()
  @IsNotEmpty()
  content: string;
}
