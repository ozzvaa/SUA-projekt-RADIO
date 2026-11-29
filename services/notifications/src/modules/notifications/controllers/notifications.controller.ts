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
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { User } from '../../../utils/decorators/user.decorator';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { StationGuard } from '../../auth/guards/station.guard';
import type { AuthUser } from '../../auth/interfaces/auth-user';
import { BroadcastNotificationRequest } from '../dtos/request/broadcast-notification.request';
import { CreateNotificationRequest } from '../dtos/request/create-notification.request';
import { NotificationFilterRequest } from '../dtos/request/notification-filter.request';
import { BroadcastResponse } from '../dtos/response/broadcast.response';
import { NotificationResponse } from '../dtos/response/notification.response';
import { NotificationService } from '../services/notification.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @UseGuards(AuthGuard)
  @ApiOkResponse({ type: NotificationResponse, isArray: true })
  getAll(
    @User() user: AuthUser,
    @Query() filter: NotificationFilterRequest,
  ): Promise<NotificationResponse[]> {
    return this.notificationService.getAll(user.id, filter.unread);
  }

  @Get(':id')
  @UseGuards(AuthGuard)
  @ApiOkResponse({ type: NotificationResponse })
  getById(
    @User() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NotificationResponse> {
    return this.notificationService.getById(user.id, id);
  }

  @Post()
  @UseGuards(StationGuard)
  @ApiCreatedResponse({ type: NotificationResponse })
  create(@Body() body: CreateNotificationRequest): Promise<NotificationResponse> {
    return this.notificationService.create(body);
  }

  @Post('broadcast')
  @UseGuards(StationGuard)
  @ApiCreatedResponse({ type: BroadcastResponse })
  broadcast(@Body() body: BroadcastNotificationRequest): Promise<BroadcastResponse> {
    return this.notificationService.broadcast(body);
  }

  @Put('read')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  @ApiNoContentResponse()
  markAllAsRead(@User() user: AuthUser): Promise<void> {
    return this.notificationService.markAllAsRead(user.id);
  }

  @Put(':id/read')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  @ApiNoContentResponse()
  markAsRead(@User() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.notificationService.markAsRead(user.id, id);
  }

  @Delete()
  @HttpCode(204)
  @UseGuards(AuthGuard)
  @ApiNoContentResponse()
  deleteAll(@User() user: AuthUser): Promise<void> {
    return this.notificationService.deleteAll(user.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  @ApiNoContentResponse()
  delete(@User() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.notificationService.delete(user.id, id);
  }
}
