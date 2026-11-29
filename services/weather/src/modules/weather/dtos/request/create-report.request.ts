import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CreateReportRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  locationId: string;
}
