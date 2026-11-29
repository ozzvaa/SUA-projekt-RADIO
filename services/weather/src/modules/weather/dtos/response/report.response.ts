import { ApiProperty } from '@nestjs/swagger';

export class ReportResponse {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  locationId: string;

  @ApiProperty({ example: 7.3 })
  temperature: number;

  @ApiProperty({ example: 81 })
  humidity: number;

  @ApiProperty({ example: 11.5 })
  windSpeed: number;

  @ApiProperty({ example: 2 })
  weatherCode: number;

  @ApiProperty({ example: 'Ljubljana: 7.3 °C, wind 11.5 km/h, humidity 81%.' })
  text: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
