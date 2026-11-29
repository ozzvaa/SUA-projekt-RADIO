import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class UpdateReportRequest {
  @ApiProperty({ example: 'Sunny morning in Ljubljana, 12 °C.' })
  @IsString()
  @IsNotEmpty()
  text: string;
}
