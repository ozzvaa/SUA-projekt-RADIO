import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { correlationHeaders } from '../../../utils/correlation/correlation-context';
import { AuthUser } from '../interfaces/auth-user';

interface UsersAuthenticateResponse {
  user_id: string;
  role: AuthUser['role'];
}

@Injectable()
export class AuthService {
  private readonly usersServiceUrl: string;

  constructor(configService: ConfigService) {
    this.usersServiceUrl = configService.get<string>('USERS_SERVICE_URL', 'http://users-api:8000');
  }

  async authenticate(token: string): Promise<AuthUser> {
    const response = await fetch(`${this.usersServiceUrl}/users/authenticate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, ...correlationHeaders() },
    }).catch(() => {
      throw new ServiceUnavailableException('Users service is unavailable');
    });

    if (!response.ok) throw new UnauthorizedException('Invalid or expired token');

    const body = (await response.json()) as UsersAuthenticateResponse;
    return { id: body.user_id, role: body.role, token };
  }
}
