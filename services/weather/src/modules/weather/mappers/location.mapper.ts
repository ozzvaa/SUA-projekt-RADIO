import { Injectable } from '@nestjs/common';
import { LocationEntity } from '../../../../libs/db/entities/location.entity';
import { LocationResponse } from '../dtos/response/location.response';

@Injectable()
export class LocationMapper {
  buildLocationResponse(location: LocationEntity): LocationResponse {
    return {
      id: location.id,
      stationId: location.stationId,
      name: location.name,
      country: location.country,
      latitude: location.latitude,
      longitude: location.longitude,
      createdAt: location.createdAt,
      updatedAt: location.updatedAt,
    };
  }

  buildLocationResponses(locations: LocationEntity[]): LocationResponse[] {
    return locations.map((location) => this.buildLocationResponse(location));
  }
}
