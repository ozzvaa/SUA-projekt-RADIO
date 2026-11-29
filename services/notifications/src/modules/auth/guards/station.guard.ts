import { ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../interfaces/auth-user';
import { AuthGuard } from './auth.guard';

@Injectable()
export class StationGuard extends AuthGuard {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);

    const { user } = context.switchToHttp().getRequest<Request & { user: AuthUser }>();
    if (user.role !== 'station') throw new ForbiddenException('Only stations can do this');
    return true;
  }
}
