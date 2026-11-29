import { ApiProperty } from '@nestjs/swagger';

export class LocationResponse {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: '665f1c2b9d3e4a0012345678' })
  stationId: string;

  @ApiProperty({ example: 'Ljubljana' })
  name: string;

  @ApiProperty({ type: String, nullable: true, example: 'Slovenia' })
  country: string | null;

  @ApiProperty({ example: 46.05108 })
  latitude: number;

  @ApiProperty({ example: 14.50513 })
  longitude: number;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}
