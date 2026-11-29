import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../interfaces/auth-user';
import { AuthService } from '../services/auth.service';

@Injectable()
export class StationGuard implements CanActivate {
  constructor(private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user: AuthUser }>();
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    if (type !== 'Bearer' || !token) throw new UnauthorizedException('Missing bearer token');

    const user = await this.authService.authenticate(token);
    if (user.role !== 'station') throw new ForbiddenException('Only stations can do this');

    request.user = user;
    return true;
  }
}
