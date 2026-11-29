import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class BroadcastNotificationRequest {
  @ApiProperty({ example: 'Traffic jam on A1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  title: string;

  @ApiProperty({ example: 'Expect delays near Vransko for the next hour.' })
  @IsString()
  @IsNotEmpty()
  message: string;
}
