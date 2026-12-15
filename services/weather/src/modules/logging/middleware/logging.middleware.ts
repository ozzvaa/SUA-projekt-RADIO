import { Injectable, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';
import {
  CORRELATION_HEADER,
  correlationContext,
} from '../../../utils/correlation/correlation-context';
import type { AuthUser } from '../../auth/interfaces/auth-user';
import { LoggerService } from '../services/logger.service';

const CORRELATION_PREFIX = '9003';

@Injectable()
export class LoggingMiddleware implements NestMiddleware {
  constructor(private readonly loggerService: LoggerService) {}

  use(request: Request & { user?: AuthUser }, response: Response, next: NextFunction): void {
    const { method, path } = request;
    const ip = request.get('X-Real-IP') || request.ip || '-';
    const correlationId =
      request.get(CORRELATION_HEADER) || `${CORRELATION_PREFIX}${randomUUID().replaceAll('-', '')}`;

    response.setHeader(CORRELATION_HEADER, correlationId);
    response.once('finish', () => {
      const userId = request.user?.id ?? '-';
      void this.loggerService.logRequest(
        path,
        correlationId,
        method,
        response.statusCode,
        ip,
        userId,
      );
    });

    correlationContext.run(correlationId, next);
  }
}
