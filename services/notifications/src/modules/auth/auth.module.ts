import { Module } from '@nestjs/common';
import { AuthGuard } from './guards/auth.guard';
import { StationGuard } from './guards/station.guard';
import { AuthService } from './services/auth.service';
import { UsersService } from './services/users.service';

@Module({
  providers: [AuthService, UsersService, AuthGuard, StationGuard],
  exports: [AuthService, UsersService, AuthGuard, StationGuard],
})
export class AuthModule {}
