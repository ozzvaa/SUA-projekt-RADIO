import { ApiProperty } from '@nestjs/swagger';

export class BroadcastResponse {
  @ApiProperty({ example: 42 })
  sent: number;
}
