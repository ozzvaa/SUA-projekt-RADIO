import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuthUser } from '../interfaces/auth-user';

interface UsersListItem {
  id: string;
  role: AuthUser['role'];
}

@Injectable()
export class UsersService {
  private readonly usersServiceUrl: string;

  constructor(configService: ConfigService) {
    this.usersServiceUrl = configService.get<string>('USERS_SERVICE_URL', 'http://users-api:8000');
  }

  async getIdsByRole(role: AuthUser['role']): Promise<string[]> {
    const response = await fetch(`${this.usersServiceUrl}/users?role=${role}`).catch(() => null);
    if (!response?.ok) throw new ServiceUnavailableException('Users service is unavailable');

    const users = (await response.json()) as UsersListItem[];
    return users.map((user) => user.id);
  }
}
