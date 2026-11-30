import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateReadRequest {
  @ApiProperty({ example: true })
  @IsBoolean()
  isRead: boolean;
}
