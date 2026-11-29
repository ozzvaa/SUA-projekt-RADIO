import { BadGatewayException, Injectable, NotFoundException } from '@nestjs/common';
import { CurrentWeather } from '../interfaces/current-weather';
import { Place } from '../interfaces/place';

interface GeocodingResponse {
  results?: { name: string; country?: string; latitude: number; longitude: number }[];
}

interface ForecastApiResponse {
  current: {
    temperature_2m: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    weather_code: number;
  };
}

@Injectable()
export class OpenMeteoService {
  async findPlace(name: string): Promise<Place> {
    const params = new URLSearchParams({ name, count: '1', format: 'json' });
    const body = await this.request<GeocodingResponse>(
      `https://geocoding-api.open-meteo.com/v1/search?${params}`,
    );

    const place = body.results?.[0];
    if (!place) throw new NotFoundException(`Location "${name}" not found`);

    return {
      name: place.name,
      country: place.country ?? null,
      latitude: place.latitude,
      longitude: place.longitude,
    };
  }

  async getCurrent(latitude: number, longitude: number): Promise<CurrentWeather> {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
    });
    const { current } = await this.request<ForecastApiResponse>(
      `https://api.open-meteo.com/v1/forecast?${params}`,
    );

    return {
      temperature: current.temperature_2m,
      humidity: current.relative_humidity_2m,
      windSpeed: current.wind_speed_10m,
      weatherCode: current.weather_code,
    };
  }

  private async request<T>(url: string): Promise<T> {
    const response = await fetch(url).catch(() => null);
    if (!response?.ok) throw new BadGatewayException('Open-Meteo is unavailable');
    return (await response.json()) as T;
  }
}
