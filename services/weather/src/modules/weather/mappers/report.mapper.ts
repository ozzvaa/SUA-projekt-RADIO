import { Injectable } from '@nestjs/common';
import { ReportEntity } from '../../../../libs/db/entities/report.entity';
import { ReportResponse } from '../dtos/response/report.response';

@Injectable()
export class ReportMapper {
  buildReportResponse(report: ReportEntity): ReportResponse {
    return {
      id: report.id,
      locationId: report.locationId,
      temperature: report.temperature,
      humidity: report.humidity,
      windSpeed: report.windSpeed,
      weatherCode: report.weatherCode,
      text: report.text,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
    };
  }

  buildReportResponses(reports: ReportEntity[]): ReportResponse[] {
    return reports.map((report) => this.buildReportResponse(report));
  }
}
