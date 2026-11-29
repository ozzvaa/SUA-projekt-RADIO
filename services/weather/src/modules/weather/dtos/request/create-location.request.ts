import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateLocationRequest {
  @ApiProperty({ example: 'Ljubljana' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;
}
