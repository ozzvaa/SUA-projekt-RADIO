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
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { User } from '../../../utils/decorators/user.decorator';
import { StationGuard } from '../../auth/guards/station.guard';
import type { AuthUser } from '../../auth/interfaces/auth-user';
import { CreateReportRequest } from '../dtos/request/create-report.request';
import { ReportFilterRequest } from '../dtos/request/report-filter.request';
import { UpdateReportRequest } from '../dtos/request/update-report.request';
import { ReportResponse } from '../dtos/response/report.response';
import { ReportService } from '../services/report.service';

@ApiTags('Reports')
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportService: ReportService) {}

  @Get()
  @ApiOkResponse({ type: ReportResponse, isArray: true })
  getByLocationId(@Query() filter: ReportFilterRequest): Promise<ReportResponse[]> {
    return this.reportService.getByLocationId(filter.locationId);
  }

  @Post()
  @UseGuards(StationGuard)
  @ApiBearerAuth()
  @ApiCreatedResponse({ type: ReportResponse })
  create(@User() user: AuthUser, @Body() body: CreateReportRequest): Promise<ReportResponse> {
    return this.reportService.create(user.id, body);
  }

  @Put(':id')
  @UseGuards(StationGuard)
  @ApiBearerAuth()
  @ApiOkResponse({ type: ReportResponse })
  update(
    @User() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateReportRequest,
  ): Promise<ReportResponse> {
    return this.reportService.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(StationGuard)
  @ApiBearerAuth()
  delete(@User() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.reportService.delete(user.id, id);
  }
}
