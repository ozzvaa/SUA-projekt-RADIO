import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class ReportFilterRequest {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  locationId: string;
}
