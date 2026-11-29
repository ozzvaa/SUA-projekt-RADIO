import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { LocationEntity } from '../../../../libs/db/entities/location.entity';

@Injectable()
export class LocationRepository {
  constructor(
    @InjectRepository(LocationEntity)
    private readonly locationRepository: Repository<LocationEntity>,
  ) {}

  findAll(): Promise<LocationEntity[]> {
    return this.locationRepository.find({ order: { name: 'ASC' } });
  }

  findById(id: string): Promise<LocationEntity | null> {
    return this.locationRepository.findOneBy({ id });
  }

  create(data: Partial<LocationEntity>): Promise<LocationEntity> {
    return this.locationRepository.save(this.locationRepository.create(data));
  }

  async update(id: string, data: Partial<LocationEntity>): Promise<LocationEntity> {
    await this.locationRepository.update(id, data);
    return this.locationRepository.findOneByOrFail({ id });
  }

  async delete(id: string): Promise<void> {
    await this.locationRepository.delete(id);
  }
}
