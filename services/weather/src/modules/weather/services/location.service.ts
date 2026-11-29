import { Injectable, NotFoundException } from '@nestjs/common';
import { LocationEntity } from '../../../../libs/db/entities/location.entity';
import { CreateLocationRequest } from '../dtos/request/create-location.request';
import { UpdateLocationRequest } from '../dtos/request/update-location.request';
import { LocationResponse } from '../dtos/response/location.response';
import { LocationMapper } from '../mappers/location.mapper';
import { LocationRepository } from '../repositories/location.repository';
import { OpenMeteoService } from './open-meteo.service';

@Injectable()
export class LocationService {
  constructor(
    private readonly locationRepository: LocationRepository,
    private readonly locationMapper: LocationMapper,
    private readonly openMeteoService: OpenMeteoService,
  ) {}

  async getAll(): Promise<LocationResponse[]> {
    const locations = await this.locationRepository.findAll();
    return this.locationMapper.buildLocationResponses(locations);
  }

  async create(stationId: string, body: CreateLocationRequest): Promise<LocationResponse> {
    const place = await this.openMeteoService.findPlace(body.name);
    const location = await this.locationRepository.create({ ...place, stationId });
    return this.locationMapper.buildLocationResponse(location);
  }

  async update(
    stationId: string,
    id: string,
    body: UpdateLocationRequest,
  ): Promise<LocationResponse> {
    await this.getOwnedEntity(stationId, id);
    const location = await this.locationRepository.update(id, body);
    return this.locationMapper.buildLocationResponse(location);
  }

  async delete(stationId: string, id: string): Promise<void> {
    await this.getOwnedEntity(stationId, id);
    await this.locationRepository.delete(id);
  }

  async getOwnedEntity(stationId: string, id: string): Promise<LocationEntity> {
    const location = await this.getEntity(id);
    if (location.stationId !== stationId) throw new NotFoundException('Location not found');
    return location;
  }

  async getEntity(id: string): Promise<LocationEntity> {
    const location = await this.locationRepository.findById(id);
    if (!location) throw new NotFoundException('Location not found');
    return location;
  }
}
