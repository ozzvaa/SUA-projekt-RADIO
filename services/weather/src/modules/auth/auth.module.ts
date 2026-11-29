import { Module } from '@nestjs/common';
import { StationGuard } from './guards/station.guard';
import { AuthService } from './services/auth.service';

@Module({
  providers: [AuthService, StationGuard],
  exports: [AuthService, StationGuard],
})
export class AuthModule {}
