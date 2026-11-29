import { ApiProperty } from '@nestjs/swagger';

export class NotificationResponse {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: '665f1c2b9d3e4a0012345678' })
  userId: string;

  @ApiProperty({ example: 'Traffic jam on A1' })
  title: string;

  @ApiProperty({ example: 'Expect delays near Vransko for the next hour.' })
  message: string;

  @ApiProperty({ example: false })
  isRead: boolean;

  @ApiProperty()
  createdAt: Date;
}
