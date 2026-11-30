import { Injectable, NotFoundException } from '@nestjs/common';
import { ReportEntity } from '../../../../libs/db/entities/report.entity';
import { AuthUser } from '../../auth/interfaces/auth-user';
import { CreateReportRequest } from '../dtos/request/create-report.request';
import { UpdateReportRequest } from '../dtos/request/update-report.request';
import { ReportResponse } from '../dtos/response/report.response';
import { ReportMapper } from '../mappers/report.mapper';
import { ReportRepository } from '../repositories/report.repository';
import { LocationService } from './location.service';
import { NotificationsService } from './notifications.service';
import { OpenMeteoService } from './open-meteo.service';

@Injectable()
export class ReportService {
  constructor(
    private readonly reportRepository: ReportRepository,
    private readonly reportMapper: ReportMapper,
    private readonly locationService: LocationService,
    private readonly openMeteoService: OpenMeteoService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async getByLocationId(locationId: string): Promise<ReportResponse[]> {
    await this.locationService.getEntity(locationId);
    const reports = await this.reportRepository.findByLocationId(locationId);
    return this.reportMapper.buildReportResponses(reports);
  }

  async create(user: AuthUser, body: CreateReportRequest): Promise<ReportResponse> {
    const location = await this.locationService.getOwnedEntity(user.id, body.locationId);
    const weather = await this.openMeteoService.getCurrent(location.latitude, location.longitude);

    const report = await this.reportRepository.create({
      locationId: location.id,
      temperature: weather.temperature,
      humidity: weather.humidity,
      windSpeed: weather.windSpeed,
      weatherCode: weather.weatherCode,
      text: `${location.name}: ${weather.temperature} °C, wind ${weather.windSpeed} km/h, humidity ${weather.humidity}%.`,
    });
    await this.notificationsService.sendWeather(user.token, report.text);
    return this.reportMapper.buildReportResponse(report);
  }

  async update(stationId: string, id: string, body: UpdateReportRequest): Promise<ReportResponse> {
    await this.getOwnedEntity(stationId, id);
    const report = await this.reportRepository.update(id, { text: body.text });
    return this.reportMapper.buildReportResponse(report);
  }

  async delete(stationId: string, id: string): Promise<void> {
    await this.getOwnedEntity(stationId, id);
    await this.reportRepository.delete(id);
  }

  private async getEntity(id: string): Promise<ReportEntity> {
    const report = await this.reportRepository.findById(id);
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  private async getOwnedEntity(stationId: string, id: string): Promise<ReportEntity> {
    const report = await this.getEntity(id);
    if (report.location.stationId !== stationId) throw new NotFoundException('Report not found');
    return report;
  }
}
