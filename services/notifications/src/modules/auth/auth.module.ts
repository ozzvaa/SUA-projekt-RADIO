import { Module } from '@nestjs/common';
import { AuthGuard } from './guards/auth.guard';
import { StationGuard } from './guards/station.guard';
import { AuthService } from './services/auth.service';

@Module({
  providers: [AuthService, AuthGuard, StationGuard],
  exports: [AuthService, AuthGuard, StationGuard],
})
export class AuthModule {}
