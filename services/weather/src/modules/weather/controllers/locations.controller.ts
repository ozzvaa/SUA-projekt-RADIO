import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { User } from '../../../utils/decorators/user.decorator';
import { StationGuard } from '../../auth/guards/station.guard';
import type { AuthUser } from '../../auth/interfaces/auth-user';
import { CreateLocationRequest } from '../dtos/request/create-location.request';
import { UpdateLocationRequest } from '../dtos/request/update-location.request';
import { LocationResponse } from '../dtos/response/location.response';
import { LocationService } from '../services/location.service';

@ApiTags('Locations')
@Controller('locations')
export class LocationsController {
  constructor(private readonly locationService: LocationService) {}

  @Get()
  @ApiOkResponse({ type: LocationResponse, isArray: true })
  getAll(): Promise<LocationResponse[]> {
    return this.locationService.getAll();
  }

  @Post()
  @UseGuards(StationGuard)
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: LocationResponse })
  create(@User() user: AuthUser, @Body() body: CreateLocationRequest): Promise<LocationResponse> {
    return this.locationService.create(user.id, body);
  }

  @Put(':id')
  @UseGuards(StationGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: LocationResponse })
  update(
    @User() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateLocationRequest,
  ): Promise<LocationResponse> {
    return this.locationService.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(StationGuard)
  @ApiBearerAuth()
  delete(@User() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.locationService.delete(user.id, id);
  }
}
