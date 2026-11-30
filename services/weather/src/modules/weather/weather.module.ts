import { Module } from '@nestjs/common';
import { DbModule } from '../../../libs/db/db.module';
import { AuthModule } from '../auth/auth.module';
import { LocationsController } from './controllers/locations.controller';
import { ReportsController } from './controllers/reports.controller';
import { LocationMapper } from './mappers/location.mapper';
import { ReportMapper } from './mappers/report.mapper';
import { LocationRepository } from './repositories/location.repository';
import { ReportRepository } from './repositories/report.repository';
import { LocationService } from './services/location.service';
import { NotificationsService } from './services/notifications.service';
import { OpenMeteoService } from './services/open-meteo.service';
import { ReportService } from './services/report.service';

@Module({
  imports: [DbModule, AuthModule],
  controllers: [LocationsController, ReportsController],
  providers: [
    OpenMeteoService,
    NotificationsService,
    LocationService,
    ReportService,
    LocationRepository,
    ReportRepository,
    LocationMapper,
    ReportMapper,
  ],
})
export class WeatherModule {}
