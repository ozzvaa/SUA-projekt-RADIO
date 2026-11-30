import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseEnumPipe,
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
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { NotificationType } from '../../../../libs/db/enums/notification-type.enum';
import { User } from '../../../utils/decorators/user.decorator';
import { AuthGuard } from '../../auth/guards/auth.guard';
import { StationGuard } from '../../auth/guards/station.guard';
import type { AuthUser } from '../../auth/interfaces/auth-user';
import { CreateNotificationRequest } from '../dtos/request/create-notification.request';
import { CreateNotificationsRequest } from '../dtos/request/create-notifications.request';
import { NotificationFilterRequest } from '../dtos/request/notification-filter.request';
import { NotificationTypeFilterRequest } from '../dtos/request/notification-type-filter.request';
import { UpdateReadRequest } from '../dtos/request/update-read.request';
import { NotificationResponse } from '../dtos/response/notification.response';
import { NotificationService } from '../services/notification.service';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notificationService: NotificationService) {}

  @Get()
  @UseGuards(StationGuard)
  @ApiOkResponse({ type: NotificationResponse, isArray: true })
  getAll(
    @User() user: AuthUser,
    @Query() filter: NotificationFilterRequest,
  ): Promise<NotificationResponse[]> {
    return this.notificationService.getForStation(user.id, undefined, filter.unread);
  }

  @Get(':type')
  @UseGuards(StationGuard)
  @ApiParam({ name: 'type', enum: NotificationType })
  @ApiOkResponse({ type: NotificationResponse, isArray: true })
  getByType(
    @User() user: AuthUser,
    @Param('type', new ParseEnumPipe(NotificationType)) type: NotificationType,
    @Query() filter: NotificationFilterRequest,
  ): Promise<NotificationResponse[]> {
    return this.notificationService.getForStation(user.id, type, filter.unread);
  }

  @Post()
  @UseGuards(AuthGuard)
  @ApiCreatedResponse({ type: NotificationResponse })
  async create(
    @User() user: AuthUser,
    @Body() body: CreateNotificationRequest,
  ): Promise<NotificationResponse> {
    const [notification] = await this.notificationService.create(user.id, [body]);
    return notification;
  }

  @Post('batch')
  @UseGuards(AuthGuard)
  @ApiCreatedResponse({ type: NotificationResponse, isArray: true })
  createMany(
    @User() user: AuthUser,
    @Body() body: CreateNotificationsRequest,
  ): Promise<NotificationResponse[]> {
    return this.notificationService.create(user.id, body.notifications);
  }

  @Put('read')
  @HttpCode(204)
  @UseGuards(StationGuard)
  @ApiNoContentResponse()
  markAllAsRead(
    @User() user: AuthUser,
    @Query() filter: NotificationTypeFilterRequest,
  ): Promise<void> {
    return this.notificationService.markAllAsRead(user.id, filter.type);
  }

  @Put(':id/read')
  @HttpCode(204)
  @UseGuards(StationGuard)
  @ApiNoContentResponse()
  setRead(
    @User() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateReadRequest,
  ): Promise<void> {
    return this.notificationService.setRead(user.id, id, body.isRead);
  }

  @Delete()
  @HttpCode(204)
  @UseGuards(StationGuard)
  @ApiNoContentResponse()
  hideAll(@User() user: AuthUser, @Query() filter: NotificationTypeFilterRequest): Promise<void> {
    return this.notificationService.hideAll(user.id, filter.type);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(StationGuard)
  @ApiNoContentResponse()
  hide(@User() user: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    return this.notificationService.hide(user.id, id);
  }
}
