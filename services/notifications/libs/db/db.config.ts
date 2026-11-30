import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModuleOptions, TypeOrmOptionsFactory } from '@nestjs/typeorm';
import { NotificationStateEntity } from './entities/notification-state.entity';
import { NotificationEntity } from './entities/notification.entity';

@Injectable()
export class TypeOrmConfig implements TypeOrmOptionsFactory {
  constructor(private readonly configService: ConfigService) {}

  createTypeOrmOptions(): TypeOrmModuleOptions {
    return {
      type: 'postgres',
      host: this.configService.getOrThrow<string>('DB_HOST'),
      port: parseInt(this.configService.get<string>('DB_PORT', '5432'), 10),
      username: this.configService.getOrThrow<string>('DB_USER'),
      password: this.configService.getOrThrow<string>('DB_PASSWORD'),
      database: this.configService.getOrThrow<string>('DB_NAME'),
      entities: [NotificationEntity, NotificationStateEntity],
      migrations: [__dirname + '/migrations/*.js'],
      migrationsRun: true,
      synchronize: false,
      uuidExtension: 'pgcrypto',
      extra: { max: 5 },
    };
  }
}
